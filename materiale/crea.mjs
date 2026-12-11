// Crea il QR della demo e le pagine da stampare: node materiale/crea.mjs
// Poi presentazione.html si stampa in PDF dal browser (A4, senza margini, con la grafica di sfondo).
import { readFileSync, writeFileSync } from "node:fs";
import qrcode from "qrcode-generator";

const DEMO = "https://melograno.tavoloqui.it/";
const qr = qrcode(0, "M");
qr.addData(DEMO);
qr.make();
const svg = qr.createSvgTag({ cellSize: 8, margin: 32, scalable: true });
const qui = new URL(".", import.meta.url);
writeFileSync(new URL("qr-demo.svg", qui), svg);
const modello = readFileSync(new URL("presentazione.modello.html", qui), "utf8");
writeFileSync(new URL("presentazione.html", qui), modello.replace("<!--QR-->", svg));
