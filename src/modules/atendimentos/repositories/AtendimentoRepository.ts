import { AppDataSource } from "../../../data";
import { Atendimento } from "../models/Atendimento";

export const AtendimentoRepository = AppDataSource.getRepository(Atendimento)
