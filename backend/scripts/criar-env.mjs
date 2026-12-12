// Cria backend/.env a partir do .env.example na primeira execução (funciona no Windows, Linux e macOS).
import { copyFileSync, existsSync } from "node:fs";

const destino = new URL("../.env", import.meta.url);
if (!existsSync(destino)) {
  copyFileSync(new URL("../.env.example", import.meta.url), destino);
  console.log("Arquivo backend/.env criado a partir do .env.example.");
}
