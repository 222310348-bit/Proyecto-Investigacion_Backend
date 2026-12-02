import os from 'node:os';

// Adaptadores virtuales que Windows, WSL o las máquinas virtuales agregan y que no son la red real
const ADAPTADORES_VIRTUALES = /vethernet|virtualbox|vmware|hyper-v|wsl|docker|loopback|bluetooth|tailscale|zerotier|hamachi/i;
// Adaptadores físicos que conviene preferir cuando hay varios
const ADAPTADORES_FISICOS = /wi-?fi|wlan|wireless|ethernet|^eth|^en\d|^wl/i;

const esIpPrivada = (ip) =>
  ip.startsWith('192.168.') || ip.startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);

/**
 * Devuelve la IPv4 de la red a la que está conectada la PC en este momento.
 * Se puede forzar una con la variable HOST_IP (por ejemplo, si hay varios adaptadores).
 * Si no encuentra ninguna, devuelve "localhost".
 */
export function obtenerIPv4Local() {
  if (process.env.HOST_IP) return process.env.HOST_IP;

  const candidatas = Object.entries(os.networkInterfaces())
    .filter(([nombre]) => !ADAPTADORES_VIRTUALES.test(nombre))
    .flatMap(([nombre, direcciones]) =>
      (direcciones ?? [])
        .filter((dir) => dir.family === 'IPv4' && !dir.internal && !dir.address.startsWith('169.254.'))
        .map((dir) => ({
          ip: dir.address,
          puntaje: (ADAPTADORES_FISICOS.test(nombre) ? 2 : 0) + (esIpPrivada(dir.address) ? 1 : 0),
        })),
    )
    .sort((a, b) => b.puntaje - a.puntaje);

  return candidatas[0]?.ip ?? 'localhost';
}
