import { Request } from "express";

// O id vem da URL e o escritório vem do token. Aceitar qualquer um deles do corpo
// permitiria gravar em registros de outro escritório ("empresa" é a relação do tenantId).
export function removerCamposProtegidos(body: Request["body"]): Request["body"] {
  const { id, tenantId, empresa, ...camposEditaveis } = body ?? {};
  return camposEditaveis;
}
