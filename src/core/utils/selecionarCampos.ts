import { Request } from "express";

// O merge do TypeORM grava qualquer propriedade da entidade, inclusive id, tenantId e relações
// (ex.: processo: { id }). Por isso só os campos listados passam do corpo da requisição.
export function selecionarCampos<T>(body: Request["body"], campos: readonly (keyof T)[]): Partial<T> {
  const dados: Partial<T> = {};

  for (const campo of campos) {
    if (body?.[campo] !== undefined) dados[campo] = body[campo];
  }

  return dados;
}
