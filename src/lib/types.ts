export interface TestSettings {
  questionType: 'multiple choice' | 'fill-in-the-blank' | 'theory';
  numberOfQuestions: number;
}

export interface TestResult {
  question: string;
  userAnswer: string;
  isCorrect: boolean;
  feedback: string;
}
