import { Router } from "express";
import authenticate from "../core/middlewares/Auth";
import { AtendimentoController } from "../modules/atendimentos/controllers/AtendimentoController";

const router = Router();
const context = "/atendimentos"

router.use(authenticate);

router.get(`${context}/dashboard`, authenticate, AtendimentoController.dashboard);
router.get(`${context}`, authenticate, AtendimentoController.get);
router.get(`${context}/:id`, authenticate, AtendimentoController.getById);
router.post(`${context}`, authenticate, AtendimentoController.create);
router.put(`${context}/:id`, authenticate, AtendimentoController.update);
router.patch(`${context}/:id/etapa`, authenticate, AtendimentoController.alterarEtapa);
router.post(`${context}/:id/converter`, authenticate, AtendimentoController.converterEmCliente);
router.delete(`${context}/:id`, authenticate, AtendimentoController.delete);

export default router;
