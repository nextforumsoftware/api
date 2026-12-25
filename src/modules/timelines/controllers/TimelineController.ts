import { NextFunction, Request, Response } from "express";
import { TimelineService } from "../services/TimelineService";
import { removerCamposProtegidos } from "../../../core/utils/removerCamposProtegidos";

export const TimelineController = {
  async resumo(req: Request, res: Response, next: NextFunction) {
    try {
      res.json(await TimelineService.resumo(req.user!.tenantId!));
    } catch (err) {
      next(err);
    }
  },

  async listByProcesso(req: Request, res: Response, next: NextFunction) {
    try {
      const processoId = String(req.params["processoId"]);
      res.json(await TimelineService.listByProcesso(processoId, req.user!.tenantId!));
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const processoId = String(req.params["processoId"]);
      const evento = await TimelineService.create(processoId, req.user!.tenantId!, removerCamposProtegidos(req.body));
      res.status(201).json(evento);
    } catch (err) {
      next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params["id"]);
      res.json(await TimelineService.update(id, req.user!.tenantId!, removerCamposProtegidos(req.body)));
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const id = String(req.params["id"]);
      await TimelineService.remove(id, req.user!.tenantId!);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },

  async getPublic(req: Request, res: Response, next: NextFunction) {
    try {
      const processoId = String(req.params["processoId"]);
      const pin = req.query["pin"];

      if (!pin || typeof pin !== "string") {
        return res.status(400).json({ message: "PIN obrigatório" });
      }

      res.json(await TimelineService.getPublicTimeline(processoId, pin));
    } catch (err) {
      next(err);
    }
  },
};
