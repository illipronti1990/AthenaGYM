import PDFDocument from 'pdfkit';
import { buildGymContract, type GymContractData } from '@movvo/shared';

export interface ContractSignature {
  name: string;
  signedAt: Date;
  /** PNG or JPEG data URL captured on the signature pad. */
  image?: string | null;
}

export async function buildContractPdf(
  data: GymContractData,
  signature?: ContractSignature | null,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4', info: { Title: 'Contrato de matrícula' } });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font('Helvetica-Bold').fontSize(16).text('Contrato de Matrícula', { align: 'center' });
    doc.font('Helvetica').fontSize(10).fillColor('#444444');
    doc.text(data.gym.name, { align: 'center' });
    if (data.contractNumber) doc.text(`Contrato nº ${data.contractNumber}`, { align: 'center' });
    doc.fillColor('#000000').moveDown(1);

    for (const section of buildGymContract(data)) {
      if (doc.y > 720) doc.addPage();
      doc.font('Helvetica-Bold').fontSize(11).text(section.heading);
      doc.font('Helvetica').fontSize(10);
      for (const p of section.paragraphs) doc.moveDown(0.2).text(p, { align: 'justify' });
      doc.moveDown(0.7);
    }

    if (doc.y > 640) doc.addPage();
    doc.moveDown(1);
    if (signature) {
      const base64 = signature.image?.match(/^data:image\/(?:png|jpe?g);base64,(.+)$/)?.[1];
      if (base64) {
        try {
          doc.image(Buffer.from(base64, 'base64'), 50, doc.y, { fit: [220, 70] });
          doc.y += 74;
        } catch {
          // An unreadable image must not block the contract: name and date are still printed.
        }
      }
      doc.moveTo(50, doc.y).lineTo(300, doc.y).stroke('#666666').moveDown(0.4);
      doc.text(signature.name, 50);
      const when = signature.signedAt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      doc.fontSize(9).fillColor('#444444').text(`Assinado eletronicamente em ${when} (horário de Brasília)`);
    } else {
      doc.moveDown(2).moveTo(50, doc.y).lineTo(300, doc.y).stroke('#666666').moveDown(0.4);
      doc.text(data.student.name, 50);
    }
    doc.end();
  });
}
