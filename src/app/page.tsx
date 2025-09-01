'use client';

import { useState } from 'react';
import { Header } from '@/components/app/header';
import { UploadView } from '@/components/app/upload-view';
import { TestView } from '@/components/app/test-view';
import { ResultsView } from '@/components/app/results-view';
import type { TestResult, TestSettings } from '@/lib/types';

export default function Home() {
    const [view, setView] = useState<'upload' | 'testing' | 'results'>('upload');
    const [documentInfo, setDocumentInfo] = useState<{ text: string; dataUri: string; } | null>(null);
    const [firstQuestion, setFirstQuestion] = useState<string>('');
    const [results, setResults] = useState<TestResult[]>([]);
    const [testSettings, setTestSettings] = useState<TestSettings | null>(null);

    const handleTestGenerated = (generatedFirstQuestion: string, docText: string, docDataUri: string, settings: TestSettings) => {
        setFirstQuestion(generatedFirstQuestion);
        setDocumentInfo({ text: docText, dataUri: docDataUri });
        setTestSettings(settings);
        setView('testing');
    };

    const handleTestFinished = (finalResults: TestResult[]) => {
        setResults(finalResults);
        setView('results');
    };

    const handleStartNew = () => {
        setView('upload');
        setFirstQuestion('');
        setDocumentInfo(null);
        setResults([]);
        setTestSettings(null);
    };

    return (
        <div className="flex flex-col min-h-screen bg-background text-foreground">
            <Header />
            <main className="flex-grow container mx-auto px-4 py-8 flex flex-col">
                {view === 'upload' && <UploadView onTestGenerated={handleTestGenerated} />}
                {view === 'testing' && firstQuestion && documentInfo && testSettings && (
                    <TestView
                        firstQuestion={firstQuestion}
                        documentText={documentInfo.text}
                        documentDataUri={documentInfo.dataUri}
                        settings={testSettings}
                        onTestFinished={handleTestFinished}
                    />
                )}
                {view === 'results' && <ResultsView results={results} onStartNew={handleStartNew} />}
            </main>
        </div>
    );
}
