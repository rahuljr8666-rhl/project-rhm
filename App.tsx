import React, { useState } from 'react';
import Header from './components/Header';
import Footer from './components/Footer';
import HomePage from './components/HomePage';
import EmbroideryModule from './components/EmbroideryModule';
import RecolorModule from './components/RecolorModule';
import DesignModule from './components/DesignModule';
import PatternModule from './components/PatternModule';
import FashionCreatorModule from './components/FashionCreatorModule';
import ThreeDModule from './components/ThreeDModule';
import { Page } from './types';

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<Page>(Page.Home);

  const renderPage = () => {
    switch (currentPage) {
      case Page.Home:
        return <HomePage onNavigate={setCurrentPage} />;
      case Page.Embroidery:
        return <EmbroideryModule onNavigate={setCurrentPage} />;
      case Page.Recolor:
        return <RecolorModule onNavigate={setCurrentPage} />;
      case Page.Design:
        return <DesignModule onNavigate={setCurrentPage} />;
      case Page.Pattern:
        return <PatternModule onNavigate={setCurrentPage} />;
      case Page.ThreeDVisualization:
        return <ThreeDModule onNavigate={setCurrentPage} />;
      case Page.FashionCreator:
        return <FashionCreatorModule onNavigate={setCurrentPage} />;
      default:
        return <HomePage onNavigate={setCurrentPage} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans flex flex-col">
      <Header onNavigate={setCurrentPage} />
      <main className="flex-grow container mx-auto px-4 py-8 sm:py-12">
          {renderPage()}
      </main>
      <Footer />
    </div>
  );
};

export default App;