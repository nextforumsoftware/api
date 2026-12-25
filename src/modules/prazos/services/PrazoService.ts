import { v4 as uuidv4 } from 'uuid';
import { Between, ILike, LessThan } from 'typeorm';
import { Prazo } from '../models/Prazo';
import { StatusPrazoEnum } from '../models/StatusPrazoEnum';
import { PrazoRepository } from '../repositories/PrazoRepository';
import { ProcessoRepository } from '../../processos/repositories/ProcessoRepository';
import { AuthRepository } from '../../users/repositories/AuthRepository';
import { AppError, NotFoundException } from '../../../core/exceptions/HttpException';
import { isUuid } from '../../../core/utils/uuid';

type ListFilters = {
  term?: string;
  status?: string;
  processoId?: string;
}

export type PrazoResposta = Omit<Prazo, 'processo' | 'responsavel'> & {
  processo: { id: string; numeroProcesso: string };
  responsavel: { id: string; nome: string } | null;
};

const RELATIONS = ['processo', 'responsavel'];

// As relações vêm completas do banco (o responsável traz até o hash da senha).
function paraResposta(prazo: Prazo): PrazoResposta {
  const { processo, responsavel, ...dados } = prazo;

  return {
    ...dados,
    processo: { id: processo.id, numeroProcesso: processo.numeroProcesso },
    responsavel: responsavel ? { id: responsavel.id, nome: responsavel.nome } : null,
  };
}

async function buscarResposta(id: string, tenantId: string): Promise<PrazoResposta> {
  const prazo = await PrazoRepository.findOne({ where: { id, tenantId }, relations: RELATIONS });
  if (!prazo) throw new NotFoundException("Prazo não encontrado");
  return paraResposta(prazo);
}

async function validarProcesso(processoId: string, tenantId: string): Promise<void> {
  const isDoEscritorio = isUuid(processoId) && await ProcessoRepository.existsBy({ id: processoId, tenantId });
  if (!isDoEscritorio) throw new NotFoundException("Processo não encontrado");
}

async function validarResponsavel(responsavelId: string, tenantId: string): Promise<void> {
  const isDoEscritorio = isUuid(responsavelId)
    && await AuthRepository.existsBy({ id: responsavelId, empresa: { id: tenantId } });
  if (!isDoEscritorio) throw new NotFoundException("Responsável não encontrado");
}

function hojeSemHora(): Date {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  return hoje;
}

export const PrazoService = {
  async list(
    tenantId: string,
    page: number = 1,
    rpp: number = 20,
    filters: ListFilters = {}
  ): Promise<{ list: PrazoResposta[], more: boolean, page: number, rpp: number }> {
    const { term, status, processoId } = filters;

    const baseWhere: any = {
      tenantId,
      ...(status && { status }),
      ...(processoId && { processoId }),
      ...(term && { titulo: ILike(`%${term}%`) }),
    };

    const [list, total] = await PrazoRepository.findAndCount({
      where: baseWhere,
      relations: RELATIONS,
      skip: (page - 1) * rpp,
      take: rpp,
      order: { data: 'ASC' },
    });

    return { list: list.map(paraResposta), more: page * rpp < total, page, rpp };
  },

  async get(id: string, tenantId: string): Promise<PrazoResposta> {
    if (id == null) throw new NotFoundException("Erro ao buscar prazo");

    return buscarResposta(id, tenantId);
  },

  async create(data: Partial<Prazo> & { tenantId: string }): Promise<Prazo> {
    if (!data.processoId) throw new AppError("Processo não informado");
    if (!data.titulo) throw new AppError("Título do prazo não informado");
    if (!data.data) throw new AppError("Data do prazo não informada");
    await validarProcesso(data.processoId, data.tenantId);
    if (data.responsavelId) await validarResponsavel(data.responsavelId, data.tenantId);

    data.id = uuidv4();
    const newPrazo = PrazoRepository.create(data);
    return PrazoRepository.save(newPrazo);
  },

  async update(id: string, tenantId: string, data: Partial<Prazo>): Promise<PrazoResposta> {
    const prazo = await PrazoRepository.findOneBy({ id, tenantId });
    if (!prazo) throw new NotFoundException("Prazo não encontrado");

    if (data.processoId && data.processoId !== prazo.processoId) await validarProcesso(data.processoId, tenantId);
    if (data.responsavelId && data.responsavelId !== prazo.responsavelId) {
      await validarResponsavel(data.responsavelId, tenantId);
    }

    PrazoRepository.merge(prazo, data);
    await PrazoRepository.save(prazo);

    return buscarResposta(id, tenantId);
  },

  async updateStatus(id: string, tenantId: string, status: StatusPrazoEnum): Promise<PrazoResposta> {
    const prazo = await PrazoRepository.findOneBy({ id, tenantId });
    if (!prazo) throw new NotFoundException("Prazo não encontrado");

    prazo.status = status;
    await PrazoRepository.save(prazo);

    return buscarResposta(id, tenantId);
  },

  async remove(id: string, tenantId: string): Promise<void> {
    const prazo = await PrazoRepository.findOneBy({ id, tenantId });
    if (!prazo) throw new NotFoundException("Prazo não encontrado");

    await PrazoRepository.remove(prazo);
  },

  async dashboard(tenantId: string): Promise<{
    pendentes: number;
    vencidos: number;
    proximos7Dias: number;
    proximosPrazos: PrazoResposta[];
  }> {
    const hoje = hojeSemHora();
    const em7Dias = new Date(hoje);
    em7Dias.setDate(em7Dias.getDate() + 7);

    const [pendentes, vencidos, proximos7Dias, proximosPrazos] = await Promise.all([
      PrazoRepository.count({ where: { tenantId, status: StatusPrazoEnum.PENDENTE } }),
      PrazoRepository.count({
        where: { tenantId, status: StatusPrazoEnum.PENDENTE, data: LessThan(hoje) },
      }),
      PrazoRepository.count({
        where: { tenantId, status: StatusPrazoEnum.PENDENTE, data: Between(hoje, em7Dias) },
      }),
      PrazoRepository.find({
        where: { tenantId, status: StatusPrazoEnum.PENDENTE },
        relations: RELATIONS,
        order: { data: 'ASC' },
        take: 10,
      }),
    ]);

    return { pendentes, vencidos, proximos7Dias, proximosPrazos: proximosPrazos.map(paraResposta) };
  },
};
