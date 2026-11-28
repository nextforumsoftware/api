import { randomUUID } from "node:crypto";
import { FindOptionsOrder, FindOptionsWhere, ILike, In, LessThan, LessThanOrEqual } from "typeorm";
import { AppDataSource } from "../../../data";
import { Atendimento } from "../models/Atendimento";
import { EtapaAtendimentoEnum } from "../models/EtapaAtendimentoEnum";
import { OrigemAtendimentoEnum } from "../models/OrigemAtendimentoEnum";
import { MotivoPerdaEnum } from "../models/MotivoPerdaEnum";
import { AtendimentoRepository } from "../repositories/AtendimentoRepository";
import { TipoAcaoProcessoEnum } from "../../processos/models/TipoAcaoProcessoEnum";
import { TipoClienteEnum } from "../../clientes/models/TipoClienteEnum";
import { ClienteRepository } from "../../clientes/repositories/ClienteRepository";
import { ClienteService } from "../../clientes/services/ClienteService";
import { AuthRepository } from "../../users/repositories/AuthRepository";
import { AppError, NotFoundException } from "../../../core/exceptions/HttpException";
import { adicionarDias, fimDoMes, inicioDoMes, isDataIso, todayIso } from "../../../core/utils/dataIso";
import { centavosValidos, deCentavos } from "../../../core/utils/centavos";
import { textoOpcional } from "../../../core/utils/texto";
import { isUuid } from "../../../core/utils/uuid";

type ListFilters = {
  term?: string;
  etapa?: string;
  origem?: string;
  area?: string;
  responsavelId?: string;
};

export type DadosAtendimento = {
  nome?: unknown;
  telefone?: unknown;
  email?: unknown;
  area?: unknown;
  origem?: unknown;
  relato?: unknown;
  dataAtendimento?: unknown;
  proximoContato?: unknown;
  valorProposta?: unknown;
  responsavelId?: unknown;
  clienteId?: unknown;
};

export type DadosEtapa = {
  etapa?: unknown;
  motivoPerda?: unknown;
};

export type DadosConversao = {
  tipoCliente?: unknown;
};

export type DadosPeriodo = {
  inicio?: unknown;
  fim?: unknown;
};

type Vinculo = { id: string; nome: string };

export type AtendimentoResposta = Omit<Atendimento, "responsavel" | "cliente"> & {
  responsavel: Vinculo | null;
  cliente: Vinculo | null;
};

type Conversao = { recebidos: number; contratados: number; naoContratados: number };

type ConversaoPorGrupo<T> = Conversao & T;

export type DashboardAtendimentos = {
  periodo: { inicio: string; fim: string };
  recebidos: number;
  emAndamento: number;
  contratados: number;
  naoContratados: number;
  taxaConversao: number | null;
  valorContratado: number;
  retornosAtrasados: number;
  retornosHoje: number;
  funil: { etapa: EtapaAtendimentoEnum; total: number }[];
  porOrigem: ConversaoPorGrupo<{ origem: OrigemAtendimentoEnum }>[];
  porArea: ConversaoPorGrupo<{ area: TipoAcaoProcessoEnum }>[];
  motivosPerda: { motivo: MotivoPerdaEnum; total: number }[];
  proximosRetornos: AtendimentoResposta[];
};

const RELATIONS = ["responsavel", "cliente"];
const ETAPAS_ATIVAS = [EtapaAtendimentoEnum.NOVO, EtapaAtendimentoEnum.EM_ANALISE, EtapaAtendimentoEnum.PROPOSTA_ENVIADA];
const ETAPAS_ENCERRADAS = [EtapaAtendimentoEnum.CONTRATADO, EtapaAtendimentoEnum.NAO_CONTRATADO];
const DIAS_PROXIMOS_RETORNOS = 7;
const FORMATO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValorDoEnum<T extends Record<string, string>>(enumerado: T, valor: unknown): valor is T[keyof T] {
  const valores: string[] = Object.values(enumerado);
  return typeof valor === "string" && valores.includes(valor);
}

function isEtapaEncerrada(etapa: EtapaAtendimentoEnum): boolean {
  return ETAPAS_ENCERRADAS.includes(etapa);
}

function paraResposta(atendimento: Atendimento): AtendimentoResposta {
  const { responsavel, cliente, ...dados } = atendimento;

  return {
    ...dados,
    responsavel: responsavel ? { id: responsavel.id, nome: responsavel.nome } : null,
    cliente: cliente ? { id: cliente.id, nome: cliente.nome } : null,
  };
}

function validarNome(valor: unknown): string {
  const nome = textoOpcional(valor);
  if (!nome) throw new AppError("Nome não informado");
  return nome;
}

function validarEmail(valor: unknown): string | null {
  const email = textoOpcional(valor);
  if (email && !FORMATO_EMAIL.test(email)) throw new AppError("E-mail inválido");
  return email;
}

function validarMotivoPerda(valor: unknown): MotivoPerdaEnum {
  if (!isValorDoEnum(MotivoPerdaEnum, valor)) throw new AppError("Motivo da perda não informado");
  return valor;
}

function validarDataOpcional(valor: unknown, mensagem: string): string | null {
  if (valor === null || valor === undefined || valor === "") return null;
  if (!isDataIso(valor)) throw new AppError(mensagem);
  return valor;
}

function validarValorProposta(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "" || Number(valor) === 0) return null;

  const valorEmCentavos = centavosValidos(valor);
  if (valorEmCentavos === null) throw new AppError("Valor da proposta inválido");
  return deCentavos(valorEmCentavos);
}

async function validarResponsavel(tenantId: string, valor: unknown): Promise<string | null> {
  const responsavelId = textoOpcional(valor);
  if (!responsavelId) return null;
  if (!isUuid(responsavelId)) throw new NotFoundException("Responsável não encontrado");

  const isDoEscritorio = await AuthRepository.existsBy({ id: responsavelId, empresa: { id: tenantId } });
  if (!isDoEscritorio) throw new NotFoundException("Responsável não encontrado");
  return responsavelId;
}

async function validarCliente(tenantId: string, valor: unknown): Promise<string | null> {
  const clienteId = textoOpcional(valor);
  if (!clienteId) return null;
  if (!isUuid(clienteId)) throw new NotFoundException("Cliente não encontrado");

  const isDoEscritorio = await ClienteRepository.existsBy({ id: clienteId, tenantId });
  if (!isDoEscritorio) throw new NotFoundException("Cliente não encontrado");
  return clienteId;
}

async function validarCampos(dados: DadosAtendimento, tenantId: string) {
  const { area, origem, dataAtendimento } = dados;
  if (!isValorDoEnum(TipoAcaoProcessoEnum, area)) throw new AppError("Área inválida");
  if (!isValorDoEnum(OrigemAtendimentoEnum, origem)) throw new AppError("Origem inválida");
  if (!isDataIso(dataAtendimento)) throw new AppError("Data do atendimento inválida");

  const [responsavelId, clienteId] = await Promise.all([
    validarResponsavel(tenantId, dados.responsavelId),
    validarCliente(tenantId, dados.clienteId),
  ]);

  return {
    nome: validarNome(dados.nome),
    telefone: textoOpcional(dados.telefone),
    email: validarEmail(dados.email),
    area,
    origem,
    relato: textoOpcional(dados.relato),
    dataAtendimento,
    proximoContato: validarDataOpcional(dados.proximoContato, "Data de retorno inválida"),
    valorProposta: validarValorProposta(dados.valorProposta),
    responsavelId,
    clienteId,
  };
}

function dataEncerramentoAo(atendimento: Atendimento, novaEtapa: EtapaAtendimentoEnum, today: string): string | null {
  if (!isEtapaEncerrada(novaEtapa)) return null;
  if (atendimento.etapa === novaEtapa) return atendimento.dataEncerramento ?? today;
  return today;
}

async function buscarAtendimento(id: string, tenantId: string): Promise<Atendimento> {
  if (!isUuid(id)) throw new NotFoundException("Atendimento não encontrado");

  const atendimento = await AtendimentoRepository.findOne({ where: { id, tenantId }, relations: RELATIONS });
  if (!atendimento) throw new NotFoundException("Atendimento não encontrado");
  return atendimento;
}

function atendimentosDoPeriodo(tenantId: string, inicio: string, fim: string) {
  return AtendimentoRepository.createQueryBuilder("atendimento")
    .where("atendimento.tenantId = :tenantId", { tenantId })
    .andWhere("atendimento.dataAtendimento BETWEEN :inicio AND :fim", { inicio, fim });
}

async function conversaoAgrupadaPor(
  coluna: "origem" | "area",
  tenantId: string,
  inicio: string,
  fim: string
): Promise<(Conversao & { grupo: string })[]> {
  const linhas: (Conversao & { grupo: string })[] = await atendimentosDoPeriodo(tenantId, inicio, fim)
    .select(`atendimento.${coluna}`, "grupo")
    .addSelect("COUNT(*)::int", "recebidos")
    .addSelect("(COUNT(*) FILTER (WHERE atendimento.etapa = :contratado))::int", "contratados")
    .addSelect("(COUNT(*) FILTER (WHERE atendimento.etapa = :naoContratado))::int", "naoContratados")
    .setParameters({ contratado: EtapaAtendimentoEnum.CONTRATADO, naoContratado: EtapaAtendimentoEnum.NAO_CONTRATADO })
    .groupBy(`atendimento.${coluna}`)
    .orderBy("recebidos", "DESC")
    .getRawMany();

  return linhas;
}

export const AtendimentoService = {
  async list(
    tenantId: string,
    page: number = 1,
    rpp: number = 20,
    filters: ListFilters = {}
  ): Promise<{ list: AtendimentoResposta[], more: boolean, page: number, rpp: number, total: number }> {
    const { term, etapa, origem, area, responsavelId } = filters;

    const baseWhere: FindOptionsWhere<Atendimento> = {
      tenantId,
      ...(isValorDoEnum(EtapaAtendimentoEnum, etapa) ? { etapa } : {}),
      ...(isValorDoEnum(OrigemAtendimentoEnum, origem) ? { origem } : {}),
      ...(isValorDoEnum(TipoAcaoProcessoEnum, area) ? { area } : {}),
      ...(isUuid(responsavelId) ? { responsavelId } : {}),
    };

    const termo = textoOpcional(term);
    const where: FindOptionsWhere<Atendimento>[] = termo
      ? [
          { ...baseWhere, nome: ILike(`%${termo}%`) },
          { ...baseWhere, telefone: ILike(`%${termo}%`) },
          { ...baseWhere, email: ILike(`%${termo}%`) },
        ]
      : [baseWhere];

    const isListaDeEncerrados = isValorDoEnum(EtapaAtendimentoEnum, etapa) && isEtapaEncerrada(etapa);
    const order: FindOptionsOrder<Atendimento> = isListaDeEncerrados
      ? { dataEncerramento: "DESC", createdAt: "DESC" }
      : { dataAtendimento: "DESC", createdAt: "DESC" };

    const [atendimentos, total] = await AtendimentoRepository.findAndCount({
      where,
      relations: RELATIONS,
      skip: (page - 1) * rpp,
      take: rpp,
      order,
    });

    return { list: atendimentos.map(paraResposta), more: page * rpp < total, page, rpp, total };
  },

  async get(id: string, tenantId: string): Promise<AtendimentoResposta> {
    const atendimento = await buscarAtendimento(id, tenantId);
    return paraResposta(atendimento);
  },

  async create(dados: DadosAtendimento, tenantId: string, userId: string): Promise<AtendimentoResposta> {
    const campos = await validarCampos(dados, tenantId);

    const atendimento = AtendimentoRepository.create({
      id: randomUUID(),
      ...campos,
      etapa: EtapaAtendimentoEnum.NOVO,
      createdByUser: userId,
      tenantId,
    });

    await AtendimentoRepository.save(atendimento);

    return AtendimentoService.get(atendimento.id, tenantId);
  },

  async update(id: string, tenantId: string, dados: DadosAtendimento): Promise<AtendimentoResposta> {
    const atendimento = await buscarAtendimento(id, tenantId);
    const campos = await validarCampos(dados, tenantId);

    await AtendimentoRepository.update({ id: atendimento.id, tenantId }, campos);

    return AtendimentoService.get(atendimento.id, tenantId);
  },

  async alterarEtapa(id: string, tenantId: string, dados: DadosEtapa): Promise<AtendimentoResposta> {
    const atendimento = await buscarAtendimento(id, tenantId);
    if (!isValorDoEnum(EtapaAtendimentoEnum, dados.etapa)) throw new AppError("Etapa inválida");

    const etapa = dados.etapa;
    const motivoPerda = etapa === EtapaAtendimentoEnum.NAO_CONTRATADO ? validarMotivoPerda(dados.motivoPerda) : null;

    await AtendimentoRepository.update(
      { id: atendimento.id, tenantId },
      {
        etapa,
        motivoPerda,
        dataEncerramento: dataEncerramentoAo(atendimento, etapa, todayIso()),
      }
    );

    return AtendimentoService.get(atendimento.id, tenantId);
  },

  async converterEmCliente(
    id: string,
    tenantId: string,
    userId: string,
    dados: DadosConversao
  ): Promise<AtendimentoResposta> {
    if (!isUuid(id)) throw new NotFoundException("Atendimento não encontrado");
    if (!isValorDoEnum(TipoClienteEnum, dados.tipoCliente)) throw new AppError("Tipo de cliente inválido");
    const tipoCliente = dados.tipoCliente;

    await AppDataSource.transaction(async (manager) => {
      const atendimentoRepository = manager.withRepository(AtendimentoRepository);
      const atendimento = await atendimentoRepository.findOne({
        where: { id, tenantId },
        lock: { mode: "pessimistic_write" },
      });
      if (!atendimento) throw new NotFoundException("Atendimento não encontrado");
      if (atendimento.clienteId) throw new AppError("Atendimento já vinculado a um cliente");

      const cliente = await ClienteService.create(
        {
          nome: atendimento.nome,
          email: atendimento.email ?? "",
          telefone: atendimento.telefone ?? "",
          tipoCliente,
          status: true,
          observacoes: "",
          createdByUser: userId,
          tenantId,
        },
        manager
      );

      await atendimentoRepository.update(
        { id: atendimento.id, tenantId },
        {
          clienteId: cliente.id,
          etapa: EtapaAtendimentoEnum.CONTRATADO,
          motivoPerda: null,
          dataEncerramento: dataEncerramentoAo(atendimento, EtapaAtendimentoEnum.CONTRATADO, todayIso()),
        }
      );
    });

    return AtendimentoService.get(id, tenantId);
  },

  async remove(id: string, tenantId: string): Promise<void> {
    const atendimento = await buscarAtendimento(id, tenantId);
    await AtendimentoRepository.delete({ id: atendimento.id, tenantId });
  },

  async dashboard(tenantId: string, periodo: DadosPeriodo): Promise<DashboardAtendimentos> {
    const today = todayIso();
    const inicio = isDataIso(periodo.inicio) ? periodo.inicio : inicioDoMes(today);
    const fim = isDataIso(periodo.fim) ? periodo.fim : fimDoMes(today);
    if (inicio > fim) throw new AppError("Período inválido");

    const filtroRetornoPendente = { tenantId, etapa: In(ETAPAS_ATIVAS) };

    const [porEtapa, porOrigem, porArea, motivosPerda, somaContratada, retornosAtrasados, retornosHoje, proximosRetornos] =
      await Promise.all([
        atendimentosDoPeriodo(tenantId, inicio, fim)
          .select("atendimento.etapa", "etapa")
          .addSelect("COUNT(*)::int", "total")
          .groupBy("atendimento.etapa")
          .getRawMany<{ etapa: EtapaAtendimentoEnum; total: number }>(),
        conversaoAgrupadaPor("origem", tenantId, inicio, fim),
        conversaoAgrupadaPor("area", tenantId, inicio, fim),
        atendimentosDoPeriodo(tenantId, inicio, fim)
          .andWhere("atendimento.etapa = :naoContratado", { naoContratado: EtapaAtendimentoEnum.NAO_CONTRATADO })
          .select("atendimento.motivoPerda", "motivo")
          .addSelect("COUNT(*)::int", "total")
          .groupBy("atendimento.motivoPerda")
          .orderBy("total", "DESC")
          .getRawMany<{ motivo: MotivoPerdaEnum; total: number }>(),
        atendimentosDoPeriodo(tenantId, inicio, fim)
          .andWhere("atendimento.etapa = :contratado", { contratado: EtapaAtendimentoEnum.CONTRATADO })
          .select("COALESCE(SUM(atendimento.valorProposta), 0)", "total")
          .getRawOne<{ total: string }>(),
        AtendimentoRepository.countBy({ ...filtroRetornoPendente, proximoContato: LessThan(today) }),
        AtendimentoRepository.countBy({ ...filtroRetornoPendente, proximoContato: today }),
        AtendimentoRepository.find({
          where: { ...filtroRetornoPendente, proximoContato: LessThanOrEqual(adicionarDias(today, DIAS_PROXIMOS_RETORNOS)) },
          relations: RELATIONS,
          order: { proximoContato: "ASC", createdAt: "ASC" },
          take: 10,
        }),
      ]);

    function totalDaEtapa(etapa: EtapaAtendimentoEnum): number {
      return porEtapa.find((linha) => linha.etapa === etapa)?.total ?? 0;
    }

    const funil = Object.values(EtapaAtendimentoEnum).map((etapa) => ({ etapa, total: totalDaEtapa(etapa) }));
    const contratados = totalDaEtapa(EtapaAtendimentoEnum.CONTRATADO);
    const naoContratados = totalDaEtapa(EtapaAtendimentoEnum.NAO_CONTRATADO);
    const encerrados = contratados + naoContratados;

    return {
      periodo: { inicio, fim },
      recebidos: funil.reduce((soma, linha) => soma + linha.total, 0),
      emAndamento: ETAPAS_ATIVAS.reduce((soma, etapa) => soma + totalDaEtapa(etapa), 0),
      contratados,
      naoContratados,
      taxaConversao: encerrados > 0 ? contratados / encerrados : null,
      valorContratado: Number(somaContratada?.total ?? 0),
      retornosAtrasados,
      retornosHoje,
      funil,
      porOrigem: porOrigem.map(({ grupo, ...conversao }) => ({ origem: grupo as OrigemAtendimentoEnum, ...conversao })),
      porArea: porArea.map(({ grupo, ...conversao }) => ({ area: grupo as TipoAcaoProcessoEnum, ...conversao })),
      motivosPerda,
      proximosRetornos: proximosRetornos.map(paraResposta),
    };
  },
};
