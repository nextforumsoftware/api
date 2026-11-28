import { NextFunction, Request, Response } from "express";
import { AtendimentoService } from "../services/AtendimentoService";
import { tenantIdOrThrow } from "../../../core/utils/tenantIdOrThrow";
import { paginacaoDaQuery } from "../../../core/utils/paginacaoDaQuery";

export const AtendimentoController = {
  async get(req: Request, res: Response, next: NextFunction) {
    try {
      const tenantId = tenantIdOrThrow(req);
      const { page, rpp } = paginacaoDaQuery(req.query);
      const filters = {
        ...(req.query.term !== undefined && { term: req.query.term as string }),
        ...(req.query.etapa !== undefined && { etapa: req.query.etapa as string }),
        ...(req.query.origem !== undefined && { origem: req.query.origem as string }),
        ...(req.query.area !== undefined && { area: req.query.area as string }),
        ...(req.query.responsavelId !== undefined && { responsavelId: req.query.responsavelId as string }),
      };

      res.json(await AtendimentoService.list(tenantId, page, rpp, filters));
    } catch (err) { next(err); }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const tenantId = tenantIdOrThrow(req);

      res.json(await AtendimentoService.get(id, tenantId));
    } catch (err) { next(err); }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const tenantId = tenantIdOrThrow(req);
      const userId = req.user!.id;

      const atendimento = await AtendimentoService.create(req.body, tenantId, userId);
      res.status(201).json(atendimento);
    } catch (err) { next(err); }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const tenantId = tenantIdOrThrow(req);

      res.json(await AtendimentoService.update(id, tenantId, req.body));
    } catch (err) { next(err); }
  },

  async alterarEtapa(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const tenantId = tenantIdOrThrow(req);

      res.json(await AtendimentoService.alterarEtapa(id, tenantId, req.body));
    } catch (err) { next(err); }
  },

  async converterEmCliente(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const tenantId = tenantIdOrThrow(req);
      const userId = req.user!.id;

      res.json(await AtendimentoService.converterEmCliente(id, tenantId, userId, req.body));
    } catch (err) { next(err); }
  },

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const tenantId = tenantIdOrThrow(req);

      await AtendimentoService.remove(id, tenantId);
      res.status(204).send();
    } catch (err) { next(err); }
  },

  async dashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const tenantId = tenantIdOrThrow(req);
      const periodo = { inicio: req.query.inicio, fim: req.query.fim };

      res.json(await AtendimentoService.dashboard(tenantId, periodo));
    } catch (err) { next(err); }
  },
}
