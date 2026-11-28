import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index } from "typeorm";
import { EtapaAtendimentoEnum } from "./EtapaAtendimentoEnum";
import { OrigemAtendimentoEnum } from "./OrigemAtendimentoEnum";
import { MotivoPerdaEnum } from "./MotivoPerdaEnum";
import { TipoAcaoProcessoEnum } from "../../processos/models/TipoAcaoProcessoEnum";
import { Cliente } from "../../clientes/models/Cliente";
import { User } from "../../users/models/User";
import { Empresa } from "../../empresas/models/Empresa";
import { numericTransformer } from "../../../core/utils/numericTransformer";

@Entity('atendimentos')
@Index(["tenantId", "etapa"])
@Index(["tenantId", "dataAtendimento"])
export class Atendimento {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "text" })
  nome!: string;

  @Column({ type: "text", nullable: true })
  telefone?: string | null;

  @Column({ type: "text", nullable: true })
  email?: string | null;

  @Column({
    type: "enum",
    enum: TipoAcaoProcessoEnum,
    default: TipoAcaoProcessoEnum.OUTROS,
  })
  area!: TipoAcaoProcessoEnum;

  @Column({
    type: "enum",
    enum: OrigemAtendimentoEnum,
    default: OrigemAtendimentoEnum.OUTROS,
  })
  origem!: OrigemAtendimentoEnum;

  @Column({
    type: "enum",
    enum: EtapaAtendimentoEnum,
    default: EtapaAtendimentoEnum.NOVO,
  })
  etapa!: EtapaAtendimentoEnum;

  @Column({ type: "text", nullable: true })
  relato?: string | null;

  @Column({ type: "date" })
  dataAtendimento!: string;

  @Column({ type: "date", nullable: true })
  proximoContato?: string | null;

  @Column({ type: "numeric", precision: 15, scale: 2, nullable: true, transformer: numericTransformer })
  valorProposta?: number | null;

  @Column({ type: "enum", enum: MotivoPerdaEnum, nullable: true })
  motivoPerda?: MotivoPerdaEnum | null;

  @Column({ type: "date", nullable: true })
  dataEncerramento?: string | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: "responsavelId" })
  responsavel?: User | null;

  @Column({ type: "uuid", nullable: true })
  responsavelId?: string | null;

  @ManyToOne(() => Cliente, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "clienteId" })
  cliente?: Cliente | null;

  @Column({ type: "uuid", nullable: true })
  clienteId?: string | null;

  @Column({ type: "text", nullable: true })
  createdByUser!: string;

  @Column({ type: "uuid", nullable: true })
  tenantId?: string;

  @ManyToOne(() => Empresa)
  @JoinColumn({ name: "tenantId" })
  empresa?: Empresa;

  @CreateDateColumn()
  createdAt!: Date;
}
