'use client';

import { useState, useEffect, useRef } from 'react';
import { generateSingleTestQuestion } from '@/ai/flows/generate-single-test-question';
import { validateUserAnswer, type ValidateUserAnswerOutput } from '@/ai/flows/validate-user-answer';
import { answerDocumentQuestion, type AnswerDocumentQuestionOutput } from '@/ai/flows/answer-document-question';
import type { TestResult, TestSettings, Question, MultipleChoiceQuestion, TrueFalseQuestion } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Input } from '@/components/ui/input';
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
import { Loader2, CheckCircle2, XCircle, Timer, Hourglass, LogOut, Sparkles, MessageCircleQuestion } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type TestViewProps = {
    initialQuestions: Question[];
    documentInfo: { text: string; dataUri: string; };
    settings: TestSettings;
    onTestFinished: (results: TestResult[]) => void;
};

const validationSteps = [
    'Analyzing your answer...',
    'Comparing with the document...',
    'Finalizing feedback...',
];

function QnaSection({ documentText }: { documentText: string }) {
    const { toast } = useToast();
    const [qnaQuestion, setQnaQuestion] = useState('');
    const [qnaAnswer, setQnaAnswer] = useState<AnswerDocumentQuestionOutput | null>(null);
    const [isQnaLoading, setIsQnaLoading] = useState(false);

    const handleQnaSubmit = async () => {
        if (!qnaQuestion) return;

        setIsQnaLoading(true);
        setQnaAnswer(null);
        try {
            const result = await answerDocumentQuestion({
                documentContent: documentText,
                question: qnaQuestion,
            });
            setQnaAnswer(result);
        } catch (error) {
            console.error('Q&A Error:', error);
            const errorMessage = (error as Error)?.message || 'An unknown error occurred.';
            const isServiceUnavailable = errorMessage.includes('503') || errorMessage.toLowerCase().includes('overloaded');

            toast({
                variant: 'destructive',
                title: isServiceUnavailable ? 'AI Service Unavailable' : 'Error Getting Answer',
                description: isServiceUnavailable 
                    ? "The AI model is temporarily overloaded. Please try asking again in a moment."
                    : 'There was a problem communicating with the AI.',
            });
        } finally {
            setIsQnaLoading(false);
        }
    };
    
    return (
        <Accordion type="single" collapsible className="w-full">
            <AccordionItem value="qna">
                <AccordionTrigger>
                    <div className="flex items-center gap-2 text-lg font-semibold">
                       <MessageCircleQuestion className="h-5 w-5" />
                       Ask Your Document
                    </div>
                </AccordionTrigger>
                <AccordionContent className="pt-4 space-y-4">
                    <div className="flex gap-2">
                        <Input
                            placeholder="Ask a question about the document..."
                            value={qnaQuestion}
                            onChange={(e) => setQnaQuestion(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleQnaSubmit()}
                            disabled={isQnaLoading}
                        />
                        <Button onClick={handleQnaSubmit} disabled={isQnaLoading || !qnaQuestion}>
                            {isQnaLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Ask'}
                        </Button>
                    </div>
                    {isQnaLoading && (
                        <div className="p-4 rounded-md border bg-muted flex items-center gap-3 text-muted-foreground">
                            <Loader2 className="h-5 w-5 animate-spin" />
                            <span>Thinking...</span>
                        </div>
                    )}
                    {qnaAnswer && (
                        <Card className="bg-background/50">
                            <CardContent className="p-4 space-y-2">
                                <p className="font-semibold text-primary flex items-center gap-2"><Sparkles className="h-4 w-4" /> AI Answer</p>
                                <p className="text-sm">{qnaAnswer.answer}</p>
                            </CardContent>
                        </Card>
                    )}
                </AccordionContent>
            </AccordionItem>
        </Accordion>
    );
}


export function TestView({ initialQuestions, documentInfo, settings, onTestFinished }: TestViewProps) {
    const { toast, dismiss } = useToast();
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [userAnswer, setUserAnswer] = useState('');
    const [results, setResults] = useState<TestResult[]>([]);
    const [currentResult, setCurrentResult] = useState<ValidateUserAnswerOutput | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [loadingStep, setLoadingStep] = useState(0);
    const [isAnswered, setIsAnswered] = useState(false);
    
    const [timeLeft, setTimeLeft] = useState<number | null>(settings.timerEnabled && settings.timerDuration ? settings.timerDuration * 60 : null);
    
    const [questions, setQuestions] = useState<Question[]>(initialQuestions);
    const backgroundGenerationStarted = useRef(false);
    const generationErrorToastId = useRef<string | null>(null);

    const totalQuestionsToGenerate = settings.numberOfQuestions;
    const currentQuestion = questions[currentQuestionIndex];
    const progress = ((currentQuestionIndex) / totalQuestionsToGenerate) * 100;
    
    // Background question generation
    useEffect(() => {
        const generateRemainingQuestions = async () => {
            if (backgroundGenerationStarted.current || questions.length >= totalQuestionsToGenerate) {
                return;
            }
            backgroundGenerationStarted.current = true;
            
            let currentGeneratedQuestions = [...questions];

            for (let i = currentGeneratedQuestions.length; i < totalQuestionsToGenerate; i++) {
                while (isLoading) { // Pause generation if validation is in progress
                    await new Promise(resolve => setTimeout(resolve, 500));
                }

                setIsGenerating(true);
                try {
                    const result = await generateSingleTestQuestion({
                        documentContent: documentInfo.text,
                        questionType: settings.questionType,
                        difficulty: settings.difficulty,
                        questionSource: settings.questionSource,
                        existingQuestions: currentGeneratedQuestions.map(q => q.question),
                    });
                    
                    if (generationErrorToastId.current) {
                        dismiss(generationErrorToastId.current);
                        generationErrorToastId.current = null;
                    }
                    currentGeneratedQuestions.push(result);
                    setQuestions([...currentGeneratedQuestions]);
                    
                } catch (error) {
                    console.error('Failed to generate a background question:', error);
                     const errorMessage = (error as Error)?.message || 'An unknown error occurred.';
                    const isServiceUnavailable = errorMessage.includes('503') || errorMessage.toLowerCase().includes('overloaded');
                    if (isServiceUnavailable) {
                        if (!generationErrorToastId.current) {
                           const { id } = toast({
                                variant: 'destructive',
                                title: 'AI Service Temporarily Unavailable',
                                description: "The AI is overloaded. We'll keep trying to generate the next question in the background.",
                            });
                            generationErrorToastId.current = id;
                        }
                        // Retry after a delay
                        await new Promise(resolve => setTimeout(resolve, 5000));
                        i--; // Decrement to retry the same question index
                    } else {
                        // For other errors, maybe stop or show a different message
                        toast({
                            variant: 'destructive',
                            title: 'Question Generation Failed',
                            description: "There was an error generating a new question. The test may not have the full number of questions.",
                        });
                        // Stop trying to generate more questions
                        break;
                    }
                } finally {
                    setIsGenerating(false);
                }
            }
             if (generationErrorToastId.current) {
                dismiss(generationErrorToastId.current);
                generationErrorToastId.current = null;
            }
        };

        generateRemainingQuestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLoading]); // Rerun when loading state changes


     useEffect(() => {
        if (!settings.timerEnabled) return;

        if (timeLeft === 0) {
            const finalResults = [...results];
             if (results.length < questions.length) {
                if (!results.find(r => r.question.question === currentQuestion.question)) {
                    finalResults.push({
                        question: currentQuestion,
                        userAnswer: '',
                        isCorrect: false,
                        feedback: "Time ran out and this question was skipped.",
                    });
                }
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
            return;
        }

        if (!timeLeft) return;

        const intervalId = setInterval(() => {
            // Pause timer if AI is busy
            if (!isLoading && !isGenerating) {
                setTimeLeft(prev => prev! - 1);
            }
        }, 1000);

        return () => clearInterval(intervalId);
    }, [timeLeft, onTestFinished, settings.timerEnabled, results, currentQuestion, currentQuestionIndex, questions, isLoading, isGenerating]);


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
        
        let finalAnswer = userAnswer;
        
        if ((currentQuestion.type === 'multiple choice' || currentQuestion.type === 'true or false') && userAnswer === '') {
             toast({
                variant: 'destructive',
                title: 'No Answer Selected',
                description: 'Please select an option before submitting.',
            });
            setIsLoading(false);
            return;
        }
        
        try {
             let validationResult: ValidateUserAnswerOutput;

             if(currentQuestion.type === 'multiple choice') {
                const isCorrect = userAnswer === (currentQuestion as MultipleChoiceQuestion).correctAnswer;
                const feedback = isCorrect 
                    ? "Correct!" 
                    : `Incorrect. The correct answer is ${(currentQuestion as MultipleChoiceQuestion).correctAnswer}.`;
                validationResult = { isCorrect, feedback };
             } else if (currentQuestion.type === 'true or false') {
                const isCorrect = userAnswer === String((currentQuestion as TrueFalseQuestion).correctAnswer);
                const feedback = isCorrect
                    ? "Correct!" 
                    : `Incorrect. The correct answer is ${String((currentQuestion as TrueFalseQuestion).correctAnswer)}.`;
                validationResult = { isCorrect, feedback };
             } else {
                validationResult = await validateUserAnswer({
                    documentContent: documentInfo.text,
                    question: currentQuestion.question,
                    questionType: currentQuestion.type,
                    userAnswer: finalAnswer,
                    questionSource: settings.questionSource,
                });
             }
            
            setCurrentResult(validationResult);
            setResults(prev => [...prev, { question: currentQuestion, userAnswer: finalAnswer, ...validationResult }]);
            setIsAnswered(true);
        } catch (error) {
            console.error(error);
            const errorMessage = (error as Error)?.message || 'An unknown error occurred.';
            const isServiceUnavailable = errorMessage.includes('503') || errorMessage.toLowerCase().includes('overloaded');

            toast({
                variant: 'destructive',
                title: isServiceUnavailable ? 'AI Service Unavailable' : 'Validation Error',
                description: isServiceUnavailable ? 'The AI model is currently overloaded. Your answer could not be validated.' : "An error occurred while validating your answer.",
            });
            
            const errorResult = {
                question: currentQuestion,
                userAnswer: finalAnswer,
                isCorrect: false,
                feedback: isServiceUnavailable ? "Couldn't validate the answer due to an AI service error. The model is overloaded." : "Couldn't validate the answer due to an unexpected error."
            };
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
        
        if (currentQuestionIndex < totalQuestionsToGenerate - 1) {
            setCurrentQuestionIndex(prev => prev + 1);
        } else {
            onTestFinished([...results, skippedResult]);
        }
    };

    const handleNext = () => {
        if (currentQuestionIndex < totalQuestionsToGenerate - 1) {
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
    
    const renderAnswerInput = () => {
        switch (currentQuestion.type) {
            case 'multiple choice':
                const mcq = currentQuestion as MultipleChoiceQuestion;
                return (
                    <RadioGroup value={userAnswer} onValueChange={setUserAnswer} disabled={isAnswered || isLoading} className="space-y-2">
                        {mcq.choices.map((choice, index) => (
                            <div key={index} className="flex items-center space-x-3 p-3 rounded-md border border-input has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                                <RadioGroupItem value={choice} id={`choice-${index}`} />
                                <Label htmlFor={`choice-${index}`} className="flex-1 cursor-pointer">{choice}</Label>
                            </div>
                        ))}
                    </RadioGroup>
                );
            case 'true or false':
                 return (
                    <div className="flex flex-col sm:flex-row gap-4">
                        <Button
                            variant={userAnswer === 'true' ? 'default' : 'outline'}
                            onClick={() => setUserAnswer('true')}
                            disabled={isAnswered || isLoading}
                            className="flex-1 h-12 text-lg"
                        >
                            True
                        </Button>
                        <Button
                             variant={userAnswer === 'false' ? 'default' : 'outline'}
                             onClick={() => setUserAnswer('false')}
                             disabled={isAnswered || isLoading}
                             className="flex-1 h-12 text-lg"
                        >
                            False
                        </Button>
                    </div>
                );
            case 'fill-in-the-blank':
            case 'theory':
            default:
                return (
                    <Textarea
                        placeholder="Your answer here..."
                        value={userAnswer}
                        onChange={(e) => setUserAnswer(e.target.value)}
                        rows={5}
                        disabled={isAnswered || isLoading}
                    />
                );
        }
    };
    
    const questionsAvailable = questions.length;
    const isNextQuestionReady = questions.length > currentQuestionIndex + 1;
    const isTestFinished = currentQuestionIndex >= totalQuestionsToGenerate - 1;


    return (
        <div className="w-full max-w-3xl mx-auto flex-grow flex flex-col justify-center space-y-4">
            <div className="flex justify-between items-center gap-4">
                 <div className="flex-1">
                    <Progress value={progress} className="w-full h-4" />
                 </div>
                 <div className="flex items-center gap-4">
                    {timeLeft !== null && (
                        <div className="flex items-center gap-2 text-lg font-semibold text-primary shrink-0">
                            {isLoading || isGenerating ? <Hourglass className="h-5 w-5 animate-spin" /> : <Timer className="h-5 w-5" />}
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
                <CardContent className="space-y-6">
                    <p className="text-lg font-medium">{currentQuestion.question}</p>
                    
                    {renderAnswerInput()}
                    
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
                            <Button onClick={handleNext} className="w-full sm:w-auto" disabled={isGenerating && !isNextQuestionReady}>
                                 {isGenerating && !isNextQuestionReady ? (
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

            <QnaSection documentText={documentInfo.text} />
        </div>
    );
}

    

    