import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';

function subjectivePromptParagraphs(part, depth = 0) {
  const children = Array.isArray(part.sub_questions) ? part.sub_questions : [];
  return [
    new Paragraph({
      children: [new TextRun({ text: `(${part.label}) ${part.prompt_text}`, bold: true })],
      indent: { left: 360 * (depth + 1) },
      spacing: { before: 120, after: 60 },
      keepNext: children.length > 0,
    }),
    ...(part.requires_diagram && part.diagram_spec
      ? [new Paragraph({ text: `[Diagram: ${part.diagram_spec}]`, indent: { left: 360 * (depth + 1) }, spacing: { after: 60 } })]
      : []),
    new Paragraph({ text: `(${part.marks} marks)`, indent: { left: 360 * (depth + 1) }, spacing: { after: 100 } }),
    ...children.flatMap((child) => subjectivePromptParagraphs(child, depth + 1)),
  ];
}

function subjectiveMarkingParagraphs(part, depth = 0) {
  const children = Array.isArray(part.sub_questions) ? part.sub_questions : [];
  if (children.length) {
    return [
      new Paragraph({ text: `(${part.label}) ${part.prompt_text} (${part.marks} marks)`, bold: true, indent: { left: 360 * (depth + 1) }, spacing: { before: 100, after: 60 } }),
      ...children.flatMap((child) => subjectiveMarkingParagraphs(child, depth + 1)),
    ];
  }
  return [
    new Paragraph({ text: `(${part.label}) Model answer: ${part.model_answer}`, bold: true, indent: { left: 360 * (depth + 1) }, spacing: { before: 100, after: 60 } }),
    ...(part.marking_scheme?.steps || []).map((step) => new Paragraph({
      text: `${step.description} (${step.mark_type}: ${step.marks} mark${step.marks === 1 ? '' : 's'})`,
      indent: { left: 360 * (depth + 2) },
      spacing: { after: 60 },
    })),
  ];
}

export async function createQuestionDocument(batch) {
  if (batch.question_format === 'subjective') {
    const metadata = batch.exam_metadata || {};
    const paper = [
      new Paragraph({ text: 'Mathematics question paper', heading: HeadingLevel.TITLE }),
      new Paragraph({
        text: [metadata.class_level || batch.indicator.level, metadata.subject || 'Mathematics', `${batch.total_marks || metadata.total_marks} marks`].filter(Boolean).join(' | '),
        spacing: { after: 180 },
      }),
      new Paragraph({ text: metadata.instructions || 'Answer all questions.', spacing: { after: 260 } }),
      ...batch.questions.flatMap((question, index) => [
        new Paragraph({ text: `${index + 1}. ${question.strand || 'Mathematics'} (${question.total_marks} marks)`, heading: HeadingLevel.HEADING_1, spacing: { before: 200, after: 100 } }),
        ...question.sub_questions.flatMap((part) => subjectivePromptParagraphs(part)),
      ]),
      new Paragraph({ text: 'Teacher marking guide', heading: HeadingLevel.TITLE, pageBreakBefore: true }),
      ...batch.questions.flatMap((question, index) => [
        new Paragraph({ text: `${index + 1}. ${question.strand || 'Mathematics'} (${question.total_marks} marks)`, heading: HeadingLevel.HEADING_1, spacing: { before: 160, after: 100 } }),
        ...question.sub_questions.flatMap((part) => subjectiveMarkingParagraphs(part)),
      ]),
    ];
    return Packer.toBlob(new Document({ sections: [{ children: paper }] }));
  }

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
  link.download = `${subject || 'questions'}-${batch.question_format === 'subjective' ? 'subjective-paper' : 'questions'}.docx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
