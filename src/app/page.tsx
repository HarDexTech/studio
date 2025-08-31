'use client';

import { useState } from 'react';
import { Header } from '@/components/app/header';
import { UploadView } from '@/components/app/upload-view';
import { TestView } from '@/components/app/test-view';
import { ResultsView } from '@/components/app/results-view';
import type { TestResult } from '@/lib/types';
import { Toaster } from "@/components/ui/toaster"

export default function Home() {
    const [view, setView] = useState<'upload' | 'testing' | 'results'>('upload');
    const [documentText, setDocumentText] = useState<string>('');
    const [questions, setQuestions] = useState<string[]>([]);
    const [results, setResults] = useState<TestResult[]>([]);

    const handleTestGenerated = (generatedQuestions: string[], docText: string) => {
        setQuestions(generatedQuestions);
        setDocumentText(docText);
        setView('testing');
    };

    const handleTestFinished = (finalResults: TestResult[]) => {
        setResults(finalResults);
        setView('results');
    };

    const handleStartNew = () => {
        setView('upload');
        setQuestions([]);
        setDocumentText('');
        setResults([]);
    };

    return (
        <div className="flex flex-col min-h-screen bg-background text-foreground">
            <Header />
            <main className="flex-grow container mx-auto px-4 py-8 flex flex-col">
                {view === 'upload' && <UploadView onTestGenerated={handleTestGenerated} />}
                {view === 'testing' && questions.length > 0 && documentText && <TestView questions={questions} documentText={documentText} onTestFinished={handleTestFinished} />}
                {view === 'results' && <ResultsView results={results} onStartNew={handleStartNew} />}
            </main>
        </div>
    );
}
