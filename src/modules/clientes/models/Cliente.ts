import { Entity, PrimaryGeneratedColumn, Column, OneToMany, ManyToOne, JoinColumn } from "typeorm";
import { TipoClienteEnum } from "./TipoClienteEnum";
import { Processo } from "../../processos/models/Processo";
import { Empresa } from "../../empresas/models/Empresa";

@Entity('clientes')
export class Cliente{
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "text"})
  nome!: string;

  @Column({ type: "text"})
  email?: string;

  @Column({ type: "text"})
  telefone?: string;

  @Column({ type: "text", nullable: true })
  cpfCnpj?: string | null;

  @Column({ 
    type:"enum", 
    enum: TipoClienteEnum,
    default: TipoClienteEnum.PESSOA_FISICA
  })
  tipoCliente!: TipoClienteEnum

  @Column({ 
    type: "boolean",
    default: true
  })
  status!: boolean

  @Column({type: "text"})
  observacoes?: string

  @Column({ type: "text", nullable: true })
  createdByUser!: string;

  @Column({ type: "uuid", nullable: true })
  tenantId?: string;

  @ManyToOne(() => Empresa)
  @JoinColumn({ name: "tenantId" })
  empresa?: Empresa;

  @OneToMany(() => Processo, (processo) => processo.cliente)
  @JoinColumn({ name: "processoId" })
  processos?: Processo[]
}