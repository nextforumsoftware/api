import "reflect-metadata";
import { DataSource } from "typeorm";
import dotenv from "dotenv";
import { Cliente } from "./modules/clientes/models/Cliente";
import { User } from "./modules/users/models/User";
import { Processo } from "./modules/processos/models/Processo";
import { Pasta } from "./modules/pasta/models/Pasta";
import { Arquivo } from "./modules/arquivos/models/Arquivo";
import { Jurisprudencia } from "./modules/jurisprudencias/models/Jurisprudencia";
import { Peticao } from "./modules/peticoes/models/Peticao";
import { Empresa } from "./modules/empresas/models/Empresa";
import { TimelineEvento } from "./modules/timelines/models/TimelineEvento";
import { Prazo } from "./modules/prazos/models/Prazo";
import { MovimentoProcesso } from "./modules/processos/models/MovimentoProcesso";
import { DetalhesMovimento } from "./modules/processos/models/DetalhesMovimento";
import { Honorario } from "./modules/financeiro/models/Honorario";
import { ParcelaHonorario } from "./modules/financeiro/models/ParcelaHonorario";
import { Atendimento } from "./modules/atendimentos/models/Atendimento";

dotenv.config();

export const AppDataSource = new DataSource({
  type: "postgres",
  url: process.env.DATABASE_URL!,
  synchronize: true,
  logging: false,
  entities: [
    Cliente, 
    User, 
    Processo, 
    Pasta, 
    Arquivo, 
    Jurisprudencia, 
    Peticao, 
    Empresa, 
    TimelineEvento, 
    Prazo, 
    MovimentoProcesso, 
    DetalhesMovimento, 
    Honorario, 
    ParcelaHonorario,
    Atendimento
  ],
});
