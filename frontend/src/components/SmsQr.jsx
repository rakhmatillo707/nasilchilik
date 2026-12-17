import qrcode from 'qrcode-generator';

/** Телефон камераси билан сканерланса, SMS иловаси рақам ва матн билан очилади (iPhone ва Android). Фақат шу ерда чизилади, ҳеч қаерга юборилмайди */
export default function SmsQr({ phone, text }) {
  const qr = qrcode(0, 'M');
  qr.addData(`SMSTO:+${phone}:${text}`, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return (
    <svg className="sms-qr" viewBox={`-4 -4 ${n + 8} ${n + 8}`} role="img" aria-label="SMS учун QR код" shapeRendering="crispEdges">
      <path fill="#fff" d={`M-4 -4h${n + 8}v${n + 8}h-${n + 8}z`} />
      <path fill="#000" d={d} />
    </svg>
  );
}
