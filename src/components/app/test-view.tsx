'use client';

import { useState, useEffect, useRef } from 'react';
import { generateSingleTestQuestion } from '@/ai/flows/generate-single-test-question';
import { validateUserAnswer } from '@/ai/flows/validate-user-answer';
import type { ValidateUserAnswerOutput } from '@/ai/flows/validate-user-answer';
import type { TestResult, TestSettings } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Loader2, CheckCircle2, XCircle, Timer, Hourglass, LogOut } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type TestViewProps = {
    initialQuestions: string[];
    documentInfo: { text: string; dataUri: string; };
    settings: TestSettings;
    onTestFinished: (results: TestResult[]) => void;
};

const validationSteps = [
    'Analyzing your answer...',
    'Comparing with the document...',
    'Finalizing feedback...',
];

export function TestView({ initialQuestions, documentInfo, settings, onTestFinished }: TestViewProps) {
    const { toast } = useToast();
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [userAnswer, setUserAnswer] = useState('');
    const [results, setResults] = useState<TestResult[]>([]);
    const [currentResult, setCurrentResult] = useState<ValidateUserAnswerOutput | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [loadingStep, setLoadingStep] = useState(0);
    const [isAnswered, setIsAnswered] = useState(false);
    
    const [timeLeft, setTimeLeft] = useState<number | null>(settings.timerEnabled && settings.timerDuration ? settings.timerDuration * 60 : null);
    
    const [questions, setQuestions] = useState<string[]>(initialQuestions);
    const backgroundGenerationStarted = useRef(false);

    const totalQuestionsToGenerate = settings.numberOfQuestions;
    const currentQuestion = questions[currentQuestionIndex];
    const progress = ((currentQuestionIndex) / totalQuestionsToGenerate) * 100;
    
    // Background question generation
    useEffect(() => {
        const generateRemainingQuestions = async () => {
            // This ensures we only run this process once.
            if (backgroundGenerationStarted.current) return;
            backgroundGenerationStarted.current = true;
            
            if (questions.length >= totalQuestionsToGenerate) {
                return;
            }
            
            // Create a mutable copy of the questions for our loop
            let currentGeneratedQuestions = [...questions];

            for (let i = currentGeneratedQuestions.length; i < totalQuestionsToGenerate; i++) {
                // Smart Pause: Wait if the AI is currently validating an answer.
                while (isLoading) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                }

                try {
                    const result = await generateSingleTestQuestion({
                        documentDataUri: documentInfo.dataUri,
                        questionType: settings.questionType,
                        difficulty: settings.difficulty,
                        questionSource: settings.questionSource,
                        existingQuestions: currentGeneratedQuestions, // Use up-to-date list
                    });
                    if (result.question) {
                        currentGeneratedQuestions.push(result.question);
                        // Update the main state with the new question
                        setQuestions([...currentGeneratedQuestions]);
                    }
                } catch (error) {
                    console.error('Failed to generate a background question:', error);
                    // Optional: decide how to handle a failed generation. Maybe retry or just skip.
                }
            }
        };

        generateRemainingQuestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);


     useEffect(() => {
        if (!settings.timerEnabled) return;

        if (timeLeft === 0) {
            const finalResults = [...results];
             if (results.length < questions.length) {
                // Add skipped result for the current question
                if (!results.find(r => r.question === currentQuestion)) {
                    finalResults.push({
                        question: currentQuestion,
                        userAnswer: '',
                        isCorrect: false,
                        feedback: "Time ran out and this question was skipped.",
                    });
                }
                // Add skipped results for all remaining questions
                for (let i = currentQuestionIndex + 1; i < questions.length; i++) {
                    finalResults.push({
                        question: questions[i],
                        userAnswer: '',
                        isCorrect: false,
                        feedback: "Time ran out before reaching this question.",
                    });
                }
            }
            onTestFinished(finalResults);
        }
        if (!timeLeft) return;

        const intervalId = setInterval(() => {
            if (!isLoading) { // Pause timer while validating
                setTimeLeft(prev => prev! - 1);
            }
        }, 1000);

        return () => clearInterval(intervalId);
    }, [timeLeft, onTestFinished, settings.timerEnabled, results, currentQuestion, currentQuestionIndex, questions, isLoading]);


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
        setLoadingStep(0);
        try {
            const validationResult = await validateUserAnswer({
                documentContent: documentInfo.text,
                question: currentQuestion,
                userAnswer: userAnswer,
                questionSource: settings.questionSource,
            });
            setCurrentResult(validationResult);
            setResults(prev => [...prev, { question: currentQuestion, userAnswer, ...validationResult }]);
            setIsAnswered(true);
        } catch (error) {
            console.error(error);
            const errorMessage = (error as Error)?.message || 'An unknown error occurred.';
            const isServiceUnavailable = errorMessage.includes('503') || errorMessage.toLowerCase().includes('overloaded');

            if (isServiceUnavailable) {
                toast({
                    variant: 'destructive',
                    title: 'AI Service Unavailable',
                    description: 'The AI model is currently overloaded. Please try again in a moment.',
                });
            }
            const errorResult = { question: currentQuestion, userAnswer, isCorrect: false, feedback: "Couldn't validate the answer due to an AI service error." };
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
        
        if (currentQuestionIndex < questions.length - 1) {
            setCurrentQuestionIndex(prev => prev + 1);
        } else {
            onTestFinished([...results, skippedResult]);
        }
    };

    const handleNext = () => {
        if (currentQuestionIndex < questions.length - 1) {
            setCurrentQuestionIndex(prev => prev + 1);
        } else {
            onTestFinished(results);
        }
    };

    const handleQuit = () => {
        onTestFinished(results);
    };

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    
    const questionsAvailable = questions.length;
    const isNextQuestionReady = questions.length >= currentQuestionIndex + 2;
    const isTestFinished = currentQuestionIndex >= totalQuestionsToGenerate - 1;


    return (
        <div className="w-full max-w-3xl mx-auto flex-grow flex flex-col justify-center">
            <div className="flex justify-between items-center mb-4 gap-4">
                 <div className="flex-1">
                    <Progress value={progress} className="w-full" />
                 </div>
                 <div className="flex items-center gap-4">
                    {timeLeft !== null && (
                        <div className="flex items-center gap-2 text-lg font-semibold text-primary shrink-0">
                            {isLoading ? <Hourglass className="h-5 w-5 animate-spin" /> : <Timer className="h-5 w-5" />}
                            <span>{formatTime(timeLeft)}</span>
                        </div>
                    )}
                 </div>
            </div>
            <Card className="w-full animate-in fade-in-50 duration-500" key={currentQuestionIndex}>
                <CardHeader>
                    <div className='flex justify-between items-center'>
                      <CardTitle className="text-2xl font-headline">
                          Question {currentQuestionIndex + 1} of {totalQuestionsToGenerate}
                      </CardTitle>
                      {questionsAvailable < totalQuestionsToGenerate && <div className='flex items-center gap-2 text-sm text-muted-foreground'>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Generating questions... ({questionsAvailable}/{totalQuestionsToGenerate})</span>
                      </div>}
                    </div>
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
                <CardFooter className="flex flex-col sm:flex-row gap-2 justify-between">
                    <div className="flex w-full sm:w-auto">
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="destructive" className="w-full sm:w-auto" disabled={isLoading}>
                                    <LogOut className="mr-2 h-4 w-4" />
                                    Quit Test
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                <AlertDialogTitle>Are you sure you want to quit?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Your progress for the completed questions will be saved and you will be taken to the results screen.
                                </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleQuit}>Quit</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </div>
                    <div className="flex w-full sm:w-auto gap-2">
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
                            <Button onClick={handleNext} className="w-full sm:w-auto" disabled={!isNextQuestionReady && !isTestFinished}>
                                 {(!isNextQuestionReady && !isTestFinished) ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        <span>Preparing next question...</span>
                                    </>
                                 ) : isTestFinished ? 'Finish Test' : 'Next Question'
                                 }
                            </Button>
                        )}
                    </div>
                </CardFooter>
            </Card>
        </div>
    );
}