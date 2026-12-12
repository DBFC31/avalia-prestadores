import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { ErroApp } from "../lib/erros.js";
import { usuarioRepository } from "../repositories/usuarioRepository.js";

export type Papel = "CLIENTE" | "ADMIN";
export interface UsuarioAutenticado {
  id: string;
  papel: Papel;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: UsuarioAutenticado;
    }
  }
}

export function gerarToken(u: UsuarioAutenticado): string {
  return jwt.sign({ papel: u.papel }, config.jwtSecret, {
    subject: u.id,
    expiresIn: config.jwtExpiraEm as jwt.SignOptions["expiresIn"],
  });
}

/** Verifica o JWT (RNF02): ausente, inválido ou expirado → 401. */
export async function autenticar(req: Request, _res: Response, next: NextFunction) {
  const cabecalho = req.headers.authorization;
  if (!cabecalho?.startsWith("Bearer ")) throw new ErroApp(401, "Faça login para continuar");
  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(cabecalho.slice(7), config.jwtSecret) as jwt.JwtPayload;
  } catch {
    throw new ErroApp(401, "Sessão expirada. Faça login novamente");
  }
  // A conta pode ter sido excluída depois que o token foi emitido
  const usuario = await usuarioRepository.porId(String(payload.sub));
  if (!usuario) throw new ErroApp(401, "Sessão expirada. Faça login novamente");
  req.usuario = { id: usuario.id, papel: usuario.papel };
  next();
}

export function exigirPapel(papel: Papel) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (req.usuario?.papel !== papel) throw new ErroApp(403, "Acesso restrito");
    next();
  };
}
