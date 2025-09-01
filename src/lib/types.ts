export interface TestSettings {
  questionType: 'multiple choice' | 'fill-in-the-blank' | 'theory' | 'true or false' | 'all';
  numberOfQuestions: number;
  timerEnabled: boolean;
  timerDuration: number; // in minutes
  difficulty: 'easy' | 'medium' | 'hard';
  questionSource: 'strict' | 'formed';
}

export interface TestResult {
  question: string;
  userAnswer: string;
  isCorrect: boolean;
  feedback: string;
}
