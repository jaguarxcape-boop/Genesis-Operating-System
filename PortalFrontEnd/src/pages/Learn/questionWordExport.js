import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';

export async function createQuestionDocument(batch) {
  const children = [
    new Paragraph({ text: 'Question paper', heading: HeadingLevel.TITLE }),
    new Paragraph({
      text: [batch.indicator.subject, batch.indicator.level, batch.indicator.code].filter(Boolean).join(' | '),
      spacing: { after: 320 },
    }),
    ...batch.questions.flatMap((question, index) => [
      new Paragraph({
        children: [new TextRun({ text: `${index + 1}. ${question.question_text}`, bold: true })],
        spacing: { before: 200, after: 100 },
        keepNext: true,
      }),
      ...Object.entries(question.options).map(([key, value]) => new Paragraph({
        text: `${key}. ${value}`,
        indent: { left: 360 },
        spacing: { after: 60 },
      })),
    ]),
    new Paragraph({ text: 'Answer key', heading: HeadingLevel.HEADING_1, pageBreakBefore: true }),
    ...batch.questions.map((question, index) => new Paragraph({
      children: [
        new TextRun({ text: `${index + 1}. ${question.correct_answer}`, bold: true }),
        ...(question.explanation ? [new TextRun({ text: ` - ${question.explanation}` })] : []),
      ],
      spacing: { after: 140 },
    })),
  ];

  return Packer.toBlob(new Document({ sections: [{ children }] }));
}

export async function downloadQuestionDocument(batch) {
  const blob = await createQuestionDocument(batch);
  const subject = (batch.indicator.subject || 'questions').replace(/[<>:"/\\|?*]/g, '-').trim();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${subject || 'questions'}-questions.docx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
