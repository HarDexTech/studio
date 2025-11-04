'use client';

import { useState, useRef, useEffect } from 'react';
import * as pdfjs from 'pdfjs-dist';
import mammoth from 'mammoth';
import { generateSingleTestQuestion } from '@/ai/flows/generate-single-test-question';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from "@/hooks/use-toast";
import { UploadCloud, ListChecks, Baseline, MessageSquare, Loader2, CheckSquare, Timer, BrainCircuit, Brain, BrainCog, FileText, FileJson } from 'lucide-react';
import type { TestSettings } from '@/lib/types';
import { cn } from '@/lib/utils';

type UploadViewProps = {
    onTestGenerated: (questions: string[], documentText: string, documentDataUri: string, settings: TestSettings) => void;
};

const parsingSteps = [
    'Analyzing document...',
    'Extracting text...',
    'Almost ready...',
];

const INITIAL_BATCH_SIZE = 5;
const BATCHING_THRESHOLD = 10;

export function UploadView({ onTestGenerated }: UploadViewProps) {
    const { toast } = useToast();
    const [file, setFile] = useState<File | null>(null);
    const [documentDataUri, setDocumentDataUri] = useState<string | null>(null);
    const [documentText, setDocumentText] = useState<string | null>(null);
    const [settings, setSettings] = useState<TestSettings>({
        questionType: 'multiple choice',
        numberOfQuestions: 5,
        timerEnabled: false,
        timerDuration: 10,
        difficulty: 'medium',
        questionSource: 'strict',
    });
    const [isLoading, setIsLoading] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState('');
    const [isParsing, setIsParsing] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (isParsing) {
            interval = setInterval(() => {
                setLoadingMessage(prev => {
                    const currentIndex = parsingSteps.indexOf(prev);
                    const nextIndex = (currentIndex + 1) % parsingSteps.length;
                    return parsingSteps[nextIndex];
                });
            }, 1500);
        }
        return () => clearInterval(interval);
    }, [isParsing]);


    const handleFileChange = async (selectedFile: File | null) => {
        if (!selectedFile) return;

        setFile(selectedFile);
        setIsParsing(true);
        setLoadingMessage(parsingSteps[0]);
        setDocumentDataUri(null);
        setDocumentText(null);

        const dataUriReader = new FileReader();
        dataUriReader.readAsDataURL(selectedFile);
        dataUriReader.onload = (e) => {
             const dataUri = e.target?.result as string;
             setDocumentDataUri(dataUri);
        }
        dataUriReader.onerror = () => handleError('Could not read file for data URI.');

        const arrayBufferReader = new FileReader();
        arrayBufferReader.readAsArrayBuffer(selectedFile);
        arrayBufferReader.onload = async (e) => {
            const arrayBuffer = e.target?.result as ArrayBuffer;
            if (!arrayBuffer) {
                handleError('Could not read file buffer.');
                return;
            }
            let text = '';
            try {
                 if (selectedFile.type === 'application/pdf') {
                    pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
                    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
                    for (let i = 1; i <= pdf.numPages; i++) {
                        const page = await pdf.getPage(i);
                        const content = await page.getTextContent();
                        text += content.items.map(item => 'str' in item ? item.str : '').join(' ') + '\n';
                    }
                } else if (selectedFile.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
                    const result = await mammoth.extractRawText({ arrayBuffer });
                    text = result.value;
                } else if (selectedFile.type.startsWith('text/')) {
                    text = new TextDecoder().decode(arrayBuffer);
                } else {
                     handleError("Unsupported file type. Please use PDF, DOCX, or a plain text file.");
                     return;
                }
            } catch (error) {
                 handleError('Failed to parse the document.');
                 return;
            }

            setDocumentText(text);
            setIsParsing(false);
        };
        arrayBufferReader.onerror = () => handleError('Could not read file for text extraction.');
    };
    
    const handleError = (message: string, title: string = 'Error') => {
        toast({ variant: 'destructive', title: title, description: message });
        setIsLoading(false);
        setIsParsing(false);
        if (title !== 'AI Service Unavailable') {
            setFile(null);
            setDocumentDataUri(null);
            setDocumentText(null);
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        }
    };

    const handleGenerateTest = async () => {
        if (!documentDataUri || documentText === null) {
            toast({ variant: 'destructive', title: "No file selected", description: "Please upload and process a document first." });
            return;
        }

        setIsLoading(true);

        const useBatching = settings.numberOfQuestions >= BATCHING_THRESHOLD;
        const questionsToGenerate = useBatching ? INITIAL_BATCH_SIZE : settings.numberOfQuestions;
        
        setLoadingMessage(useBatching ? `Generating initial batch of ${questionsToGenerate} questions...` : 'Warming up the AI...');

        const generatedQuestions: string[] = [];
        try {
            for (let i = 0; i < questionsToGenerate; i++) {
                if (!useBatching) {
                    setLoadingMessage(`Generating question ${i + 1} of ${settings.numberOfQuestions}...`);
                }
                const result = await generateSingleTestQuestion({
                    documentDataUri,
                    questionType: settings.questionType,
                    difficulty: settings.difficulty,
                    questionSource: settings.questionSource,
                    existingQuestions: generatedQuestions,
                });

                if (result.question) {
                    generatedQuestions.push(result.question);
                } else {
                    throw new Error("The AI failed to generate a question.");
                }
            }
            
            if (generatedQuestions.length > 0) {
                onTestGenerated(generatedQuestions, documentText, documentDataUri, settings);
            } else {
                handleError("The AI couldn't generate a test from this document. Please try another one.");
            }
        } catch (error) {
            console.error(error);
            const errorMessage = (error as Error)?.message || 'An unknown error occurred.';
            const isServiceUnavailable = errorMessage.includes('503') || errorMessage.toLowerCase().includes('overloaded');
            if (isServiceUnavailable) {
                handleError('The AI model is currently overloaded. Please try again in a moment.', 'AI Service Unavailable');
            } else {
                handleError('An unexpected error occurred while generating the test.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
    };
    const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
    };
    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
    };
    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFileChange(e.dataTransfer.files[0]);
            e.dataTransfer.clearData();
        }
    };
    
    const getButtonText = () => {
        if (isLoading) return loadingMessage;
        if (isParsing) return loadingMessage;
        return 'Generate Test';
    }

    return (
        <div className="w-full max-w-2xl mx-auto flex-grow flex items-center">
            <Card className="w-full animate-in fade-in-50 duration-500">
                <CardHeader>
                    <CardTitle className="text-3xl font-bold text-center font-headline">Create Your Test</CardTitle>
                    <CardDescription className="text-center">Upload your study material and let AI do the rest.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div
                        className={cn(
                            "border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors",
                            isDragging ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50'
                        )}
                        onClick={() => fileInputRef.current?.click()}
                        onDrop={handleDrop}
                        onDragOver={handleDragOver}
                        onDragEnter={handleDragEnter}
                        onDragLeave={handleDragLeave}
                    >
                        <input
                            type="file"
                            ref={fileInputRef}
                            className="hidden"
                            onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                            accept=".pdf,.docx,.txt"
                        />
                        <div className="flex flex-col items-center gap-2 text-muted-foreground">
                             <UploadCloud className="h-10 w-10 text-primary" />
                            {file ? (
                                <p className="font-semibold text-foreground">{file.name}</p>
                            ) : (
                                <>
                                    <p className="font-semibold text-foreground">Drag & drop your file here</p>
                                    <p>or click to browse</p>
                                    <p className="text-xs mt-2">PDF, DOCX, TXT supported</p>
                                </>
                            )}
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <Label htmlFor="question-type">Question Type</Label>
                            <Select value={settings.questionType} onValueChange={(value) => setSettings({ ...settings, questionType: value as TestSettings['questionType'] })}>
                                <SelectTrigger id="question-type" className="w-full">
                                    <SelectValue placeholder="Select type" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="multiple choice"><div className="flex items-center gap-2"><ListChecks className="w-4 h-4" /> Multiple Choice</div></SelectItem>
                                    <SelectItem value="fill-in-the-blank"><div className="flex items-center gap-2"><Baseline className="w-4 h-4" /> Fill-in-the-Blank</div></SelectItem>
                                    <SelectItem value="theory"><div className="flex items-center gap-2"><MessageSquare className="w-4 h-4" /> Open-Ended</div></SelectItem>
                                    <SelectItem value="true or false"><div className="flex items-center gap-2"><CheckSquare className="w-4 h-4" /> True or False</div></SelectItem>
                                    <SelectItem value="all"><div className="flex items-center gap-2"><ListChecks className="w-4 h-4" /> All Types</div></SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="num-questions">Number of Questions</Label>
                            <Input
                                id="num-questions"
                                type="number"
                                value={settings.numberOfQuestions}
                                onChange={(e) => setSettings({ ...settings, numberOfQuestions: Math.min(50, Math.max(1, parseInt(e.target.value, 10) || 1)) })}
                                min="1"
                                max="50"
                                className="w-full"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <Label htmlFor="difficulty">Difficulty Level</Label>
                            <Select value={settings.difficulty} onValueChange={(value) => setSettings({ ...settings, difficulty: value as TestSettings['difficulty'] })}>
                                <SelectTrigger id="difficulty" className="w-full">
                                    <SelectValue placeholder="Select difficulty" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="easy"><div className="flex items-center gap-2"><Brain className="w-4 h-4" /> Easy</div></SelectItem>
                                    <SelectItem value="medium"><div className="flex items-center gap-2"><BrainCog className="w-4 h-4" /> Medium</div></SelectItem>
                                    <SelectItem value="hard"><div className="flex items-center gap-2"><BrainCircuit className="w-4 h-4" /> Hard</div></SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                         <div className="space-y-2">
                            <Label htmlFor="question-source">Question Source</Label>                            <Select value={settings.questionSource} onValueChange={(value) => setSettings({ ...settings, questionSource: value as TestSettings['questionSource'] })}>
                                <SelectTrigger id="question-source" className="w-full">
                                    <SelectValue placeholder="Select source" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="strict"><div className="flex items-center gap-2"><FileText className="w-4 h-4" /> Strictly from Document</div></SelectItem>
                                    <SelectItem value="formed"><div className="flex items-center gap-2"><FileJson className="w-4 h-4" /> Inspired by Document</div></SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                     <div className="space-y-4">
                        <div className="flex items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                                <Label htmlFor="timer-enabled" className="text-base flex items-center gap-2"><Timer className="w-5 h-5" /> Enable Timer</Label>
                                <p className="text-sm text-muted-foreground">Add a time limit to your test.</p>
                            </div>
                            <Switch
                                id="timer-enabled"
                                checked={settings.timerEnabled}
                                onCheckedChange={(checked) => setSettings(s => ({ ...s, timerEnabled: checked }))}
                            />
                        </div>
                        {settings.timerEnabled && (
                            <div className="space-y-2 animate-in fade-in-50 duration-300">
                                <Label htmlFor="timer-duration">Timer Duration (minutes)</Label>
                                <Input
                                    id="timer-duration"
                                    type="number"
                                    value={settings.timerDuration}
                                    onChange={(e) => setSettings({ ...settings, timerDuration: parseInt(e.target.value, 10) || 1 })}
                                    min="1"
                                    className="w-full"
                                />
                            </div>
                        )}
                    </div>
                </CardContent>
                <CardFooter>
                    <Button onClick={handleGenerateTest} disabled={isLoading || isParsing || !file} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground" size="lg">
                        {(isLoading || isParsing) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {getButtonText()}
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}