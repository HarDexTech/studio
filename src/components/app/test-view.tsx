'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { validateUserAnswer } from '@/ai/flows/validate-user-answer';
import type { ValidateUserAnswerOutput } from '@/ai/flows/validate-user-answer';
import { generateSingleTestQuestion } from '@/ai/flows/generate-single-test-question';
import type { TestResult, TestSettings } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, CheckCircle2, XCircle, Timer, Zap, Hourglass } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type TestViewProps = {
    firstQuestion: string;
    documentText: string;
    documentDataUri: string;
    settings: TestSettings;
    onTestFinished: (results: TestResult[]) => void;
};

const validationSteps = [
    'Analyzing your answer...',
    'Comparing with the document...',
    'Finalizing feedback...',
    'Generating next question...',
];

export function TestView({ firstQuestion, documentText, documentDataUri, settings, onTestFinished }: TestViewProps) {
    const { toast } = useToast();
    const [questions, setQuestions] = useState<string[]>([firstQuestion]);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [userAnswer, setUserAnswer] = useState('');
    const [results, setResults] = useState<TestResult[]>([]);
    const [currentResult, setCurrentResult] = useState<ValidateUserAnswerOutput | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [loadingStep, setLoadingStep] = useState(0);
    const [isAnswered, setIsAnswered] = useState(false);
    const [isGeneratingNext, setIsGeneratingNext] = useState(false);
    
    const [timerPaused, setTimerPaused] = useState(false);
    const [timeLeft, setTimeLeft] = useState<number | null>(settings.timerEnabled && settings.timerDuration ? settings.timerDuration * 60 : null);
    const nextQuestionPromiseRef = useRef<Promise<string> | null>(null);
    
    const currentQuestion = questions[currentQuestionIndex];
    const progress = (currentQuestionIndex / settings.numberOfQuestions) * 100;

    const generateNextQuestion = useCallback(() => {
        if (questions.length >= settings.numberOfQuestions) {
            nextQuestionPromiseRef.current = null;
            return;
        }
        setIsGeneratingNext(true);
        const promise = generateSingleTestQuestion({
            documentDataUri,
            ...settings,
            existingQuestions: questions
        }).then(res => res.question);
        
        promise.catch(err => {
            console.error("Failed to generate next question:", err);
            toast({
                variant: 'destructive',
                title: 'Generation Error',
                description: 'Could not generate the next question. Please proceed to finish the test.'
            });
            return "Error: Could not generate question.";
        }).finally(() => {
            setIsGeneratingNext(false);
        });

        nextQuestionPromiseRef.current = promise;
    }, [questions, settings, documentDataUri, toast]);
    
    useEffect(() => {
        // Pre-generate the second question right away
        generateNextQuestion();
    }, [generateNextQuestion]);


     useEffect(() => {
        if (!settings.timerEnabled || timerPaused) return;

        if (timeLeft === 0) {
            const finalResults = [...results];
            // Add skipped result for the current question if not answered
            if (results.length === currentQuestionIndex) {
                 finalResults.push({
                    question: currentQuestion,
                    userAnswer: '',
                    isCorrect: false,
                    feedback: "Time ran out and this question was skipped.",
                });
            }
             // Add skipped for any remaining questions that were never even generated/seen
            const remainingCount = settings.numberOfQuestions - finalResults.length;
            for(let i=0; i < remainingCount; i++) {
                finalResults.push({
                    question: `Question ${finalResults.length + 1}`,
                    userAnswer: '',
                    isCorrect: false,
                    feedback: "Time ran out before reaching this question.",
                });
            }
            onTestFinished(finalResults);
        }
        if (!timeLeft) return;

        const intervalId = setInterval(() => {
            setTimeLeft(prev => prev! - 1);
        }, 1000);

        return () => clearInterval(intervalId);
    }, [timeLeft, onTestFinished, timerPaused, settings.timerEnabled, results, currentQuestion, currentQuestionIndex, settings.numberOfQuestions]);


    useEffect(() => {
        setUserAnswer('');
        setCurrentResult(null);
        setIsAnswered(false);
    }, [currentQuestionIndex]);
    
    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (isLoading) {
            interval = setInterval(() => {
                setLoadingStep(prev => (prev + 1) % validationSteps.length);
            }, 2000);
        }
        return () => clearInterval(interval);
    }, [isLoading]);

    const handleAnswerSubmit = async () => {
        setIsLoading(true);
        setTimerPaused(true);
        setLoadingStep(0);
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
            const errorResult = { question: currentQuestion, userAnswer, isCorrect: false, feedback: "Couldn't validate the answer. Please try again." };
            setCurrentResult(errorResult);
            setResults(prev => [...prev, errorResult]);
            setIsAnswered(true);
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleSkip = () => {
        const skippedResult = {
            question: currentQuestion,
            userAnswer: '',
            isCorrect: false,
            feedback: "This question was skipped.",
        };
        setResults(prev => [...prev, skippedResult]);
        
        if (currentQuestionIndex < settings.numberOfQuestions - 1) {
            goToNextQuestion();
        } else {
            onTestFinished([...results, skippedResult]);
        }
    };

    const goToNextQuestion = async () => {
        if (nextQuestionPromiseRef.current) {
            setIsLoading(true);
            setTimerPaused(true);
            setLoadingStep(3);
            const nextQuestion = await nextQuestionPromiseRef.current;
            nextQuestionPromiseRef.current = null;
            setIsLoading(false);
            setTimerPaused(false);
            
            if (!nextQuestion.startsWith("Error:")) {
                setQuestions(prev => [...prev, nextQuestion]);
                setCurrentQuestionIndex(prev => prev + 1);
                 // Trigger generation for the *next* next question
                generateNextQuestion();
            } else {
                 // If there was an error, finish the test
                onTestFinished(results);
            }
        } else {
            // This is the last question
            onTestFinished(results);
        }
    }

    const handleNext = () => {
        if (currentQuestionIndex < settings.numberOfQuestions - 1) {
            goToNextQuestion();
        } else {
            onTestFinished(results);
        }
    };

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    return (
        <div className="w-full max-w-3xl mx-auto flex-grow flex flex-col justify-center">
            <div className="flex justify-between items-center mb-4 gap-4">
                 <div className="flex-1">
                    <Progress value={progress} className="w-full" />
                 </div>
                 <div className="flex items-center gap-4">
                    {isGeneratingNext && (
                        <div className="flex items-center gap-1 text-sm text-muted-foreground animate-pulse">
                            <Zap className="h-4 w-4" />
                            <span>Generating...</span>
                        </div>
                    )}
                    {timeLeft !== null && (
                        <div className="flex items-center gap-2 text-lg font-semibold text-primary shrink-0">
                            {timerPaused ? <Hourglass className="h-5 w-5 animate-spin" /> : <Timer className="h-5 w-5" />}
                            <span>{formatTime(timeLeft)}</span>
                        </div>
                    )}
                 </div>
            </div>
            <Card className="w-full animate-in fade-in-50 duration-500" key={currentQuestionIndex}>
                <CardHeader>
                    <CardTitle className="text-2xl font-headline">
                        Question {currentQuestionIndex + 1} of {settings.numberOfQuestions}
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <p className="text-lg font-medium">{currentQuestion}</p>
                    <Textarea
                        placeholder="Your answer here..."
                        value={userAnswer}
                        onChange={(e) => setUserAnswer(e.target.value)}
                        rows={5}
                        disabled={isAnswered || isLoading}
                    />
                    {isAnswered && currentResult && (
                         <Alert variant={currentResult.isCorrect ? 'default' : 'destructive'} className={currentResult.isCorrect ? 'border-green-500/50 bg-green-500/10' : 'border-destructive/50'}>
                            {currentResult.isCorrect ? (
                                <CheckCircle2 className="h-4 w-4 text-green-500" />
                            ) : (
                                <XCircle className="h-4 w-4 text-destructive" />
                            )}
                            <AlertTitle className={currentResult.isCorrect ? 'text-green-400' : 'text-destructive'}>
                                {currentResult.isCorrect ? 'Correct!' : 'Incorrect'}
                            </AlertTitle>
                            <AlertDescription>
                                {currentResult.feedback}
                            </AlertDescription>
                        </Alert>
                    )}
                </CardContent>
                <CardFooter className="flex flex-col-reverse sm:flex-row gap-2 justify-between">
                    {!isAnswered ? (
                        <>
                          <Button onClick={handleSkip} variant="outline" className="w-full sm:w-auto" disabled={isLoading}>
                            Skip
                          </Button>
                          <Button onClick={handleAnswerSubmit} disabled={isLoading || !userAnswer} className="w-full sm:w-auto">
                              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                              {isLoading ? validationSteps[loadingStep] : 'Submit Answer'}
                          </Button>
                        </>
                    ) : (
                        <Button onClick={handleNext} disabled={isLoading} className="w-full">
                             {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                             {isLoading ? validationSteps[loadingStep] : (currentQuestionIndex < settings.numberOfQuestions - 1 ? 'Next Question' : 'Finish Test')}
                        </Button>
                    )}
                </CardFooter>
            </Card>
        </div>
    );
}
