'use client';

import { useState, useEffect } from 'react';
import { validateUserAnswer } from '@/ai/flows/validate-user-answer';
import type { ValidateUserAnswerOutput } from '@/ai/flows/validate-user-answer';
import type { TestResult } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, CheckCircle2, XCircle } from 'lucide-react';

type TestViewProps = {
    questions: string[];
    documentText: string;
    onTestFinished: (results: TestResult[]) => void;
};

export function TestView({ questions, documentText, onTestFinished }: TestViewProps) {
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [userAnswer, setUserAnswer] = useState('');
    const [results, setResults] = useState<TestResult[]>([]);
    const [currentResult, setCurrentResult] = useState<ValidateUserAnswerOutput | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isAnswered, setIsAnswered] = useState(false);

    const currentQuestion = questions[currentQuestionIndex];
    const progress = ((currentQuestionIndex) / questions.length) * 100;

    useEffect(() => {
        // Reset state for new question
        setUserAnswer('');
        setCurrentResult(null);
        setIsAnswered(false);
    }, [currentQuestionIndex]);

    const handleAnswerSubmit = async () => {
        setIsLoading(true);
        try {
            const validationResult = await validateUserAnswer({
                documentContent: documentText,
                question: currentQuestion,
                userAnswer: userAnswer,
            });
            setCurrentResult(validationResult);
            setResults(prev => [...prev, { question: currentQuestion, userAnswer, ...validationResult }]);
            setIsAnswered(true);
        } catch (error) {
            console.error(error);
            // In case of error, assume incorrect and provide generic feedback
            const errorResult = { question: currentQuestion, userAnswer, isCorrect: false, feedback: "Couldn't validate the answer. Please try again." };
            setCurrentResult(errorResult);
            setResults(prev => [...prev, errorResult]);
            setIsAnswered(true);
        } finally {
            setIsLoading(false);
        }
    };

    const handleNext = () => {
        if (currentQuestionIndex < questions.length - 1) {
            setCurrentQuestionIndex(prev => prev + 1);
        } else {
            onTestFinished(results);
        }
    };

    return (
        <div className="w-full max-w-3xl mx-auto flex-grow flex flex-col justify-center">
            <Progress value={progress} className="w-full mb-4" />
            <Card className="w-full animate-in fade-in-50 duration-500" key={currentQuestionIndex}>
                <CardHeader>
                    <CardTitle className="text-2xl font-headline">
                        Question {currentQuestionIndex + 1} of {questions.length}
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <p className="text-lg font-medium">{currentQuestion}</p>
                    <Textarea
                        placeholder="Your answer here..."
                        value={userAnswer}
                        onChange={(e) => setUserAnswer(e.target.value)}
                        rows={5}
                        disabled={isAnswered}
                    />
                    {isAnswered && currentResult && (
                         <Alert variant={currentResult.isCorrect ? 'default' : 'destructive'} className={currentResult.isCorrect ? 'border-green-500' : 'border-red-500'}>
                            {currentResult.isCorrect ? (
                                <CheckCircle2 className="h-4 w-4 text-green-600" />
                            ) : (
                                <XCircle className="h-4 w-4 text-red-600" />
                            )}
                            <AlertTitle className={currentResult.isCorrect ? 'text-green-700' : 'text-red-700'}>
                                {currentResult.isCorrect ? 'Correct!' : 'Incorrect'}
                            </AlertTitle>
                            <AlertDescription>
                                {currentResult.feedback}
                            </AlertDescription>
                        </Alert>
                    )}
                </CardContent>
                <CardFooter>
                    {!isAnswered ? (
                        <Button onClick={handleAnswerSubmit} disabled={isLoading || !userAnswer} className="w-full">
                            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Submit Answer
                        </Button>
                    ) : (
                        <Button onClick={handleNext} className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">
                            {currentQuestionIndex < questions.length - 1 ? 'Next Question' : 'Finish Test'}
                        </Button>
                    )}
                </CardFooter>
            </Card>
        </div>
    );
}
