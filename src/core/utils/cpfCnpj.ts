import { AppError } from "../exceptions/HttpException";

export function normalizarCpfCnpj(valor: unknown): string | null {
  if (typeof valor !== "string") return null;

  const apenasDigitos = valor.replace(/\D/g, "");
  if (apenasDigitos === "") return null;

  if (apenasDigitos.length !== 11 && apenasDigitos.length !== 14) {
    throw new AppError("CPF/CNPJ inválido.");
  }

  return apenasDigitos;
}
