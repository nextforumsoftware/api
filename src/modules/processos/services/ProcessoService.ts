import { v4 as uuidv4 } from 'uuid';
import { ILike } from 'typeorm';
import { Processo } from '../models/Processo';
import { ProcessoRepository } from '../repositories/ProcessoRepository';
import { PastaRepository } from '../../pasta/repositories/PastaRepository';
import { ClienteRepository } from '../../clientes/repositories/ClienteRepository';
import { NotFoundException } from '../../../core/exceptions/HttpException';
import { isUuid } from '../../../core/utils/uuid';

type ListFilters = {
  term?: string;
  status?: string;
  tipoAcaoProcesso?: string;
}

async function validarCliente(clienteId: string, tenantId: string): Promise<void> {
  const isDoEscritorio = isUuid(clienteId) && await ClienteRepository.existsBy({ id: clienteId, tenantId });
  if (!isDoEscritorio) throw new NotFoundException("Cliente não encontrado");
}

export const ProcessoService = {
  async list(
    tenantId: string,
    page: number = 1,
    rpp: number = 20,
    filters: ListFilters = {}
  ): Promise<{ list: Processo[], more: boolean, page: number, rpp: number }> {
    const { term, status, tipoAcaoProcesso } = filters;

    const baseWhere: any = {
      tenantId,
      ...(status && { status }),
      ...(tipoAcaoProcesso && { tipoAcaoProcesso }),
    };

    const where = term
      ? [
          { ...baseWhere, numeroProcesso: ILike(`%${term}%`) },
          { ...baseWhere, parteContraria: ILike(`%${term}%`) },
        ]
      : [baseWhere];

    const [list, total] = await ProcessoRepository.findAndCount({
      where,
      skip: (page - 1) * rpp,
      take: rpp,
      order: { createdAt: 'DESC' },
    });

    return { list, more: page * rpp < total, page, rpp };
  },

  async get(id: string, tenantId: string): Promise<Processo> {
    if(id == null) throw { status: 404, message: "Erro ao buscar proceso" };

    const processo = await ProcessoRepository.findOneBy({ id, tenantId });
    if (!processo) throw { status: 404, message: "Proceso não encontrado" };
    return processo;
  },

  async create(data: Partial<Processo> & { tenantId: string }): Promise<Processo> {
    if(!data) throw { status: 404, message: "Processo não informado" };
    if (!data.cliente) throw { status: 404, message: "Cliente não informado" };
    if (!data.numeroProcesso) throw { status: 404, message: "Número processo não informado" };
    if (!data.tipoAcaoProcesso) throw { status: 404, message: "Tipo de Ação não informado" };
    await validarCliente(data.cliente.id, data.tenantId);

    const processoId = uuidv4();
    data.id = processoId

    const novaSubpasta = PastaRepository.create({
      id: processoId,
      nome: `Processo: ${data.numeroProcesso}`,
      parentId: data.cliente.id,
      ...(data.tenantId ? { tenantId: data.tenantId } : {}),
      dataUltimaModificacao: new Date()
    })

    await PastaRepository.save(novaSubpasta);

    const newProcesso = ProcessoRepository.create(data);
    return ProcessoRepository.save(newProcesso);
  },

  async update(id: string, tenantId: string, data: Partial<Processo>): Promise<Processo> {
    const processo = await ProcessoRepository.findOneBy({ id, tenantId });
    if (!processo) throw { status: 404, message: "Proceso não encontrado" };

    if (data.clienteId && data.clienteId !== processo.clienteId) await validarCliente(data.clienteId, tenantId);

    if (data.numeroProcesso && data.numeroProcesso !== processo.numeroProcesso) {
      const pasta = await PastaRepository.findOneBy({ id });
      if (pasta) {
        pasta.nome = `Processo: ${data.numeroProcesso}`;
        pasta.dataUltimaModificacao = new Date();
        await PastaRepository.save(pasta);
      }
    }

    ProcessoRepository.merge(processo, data);
    return ProcessoRepository.save(processo);
  },

  async remove(id: string, tenantId: string): Promise<void> {
    const processo = await ProcessoRepository.findOneBy({ id, tenantId });
    if (!processo) throw { status: 404, message: "Proceso não encontrado" };

    await ProcessoRepository.remove(processo);
  },

  async dashboard(tenantId: string): Promise<{
    stats: { status: string; total: number }[];
  }> {
    const statuses = ['ANDAMENTO', 'JULGAMENTO', 'SENTENCA', 'RECURSO', 'ARQUIVADO'];

    const stats = await Promise.all(
      statuses.map(async (status) => {
        const total = await ProcessoRepository.count({
          where: { tenantId, status: status as any },
        });
        return { status, total };
      })
    );

    return { stats };
  },
};