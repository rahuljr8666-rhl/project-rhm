import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, ChevronDown, Scissors, Palette, Shirt, DraftingCompass, Wand2, Box } from 'lucide-react';
import { Page } from '../types';

interface HeaderProps {
    onNavigate: (page: Page) => void;
}

const tools: { page: Page; label: string; icon: React.ReactNode; }[] = [
    { page: Page.Embroidery, label: 'Embroidery', icon: <Scissors size={18} /> },
    { page: Page.Recolor, label: 'Fabric Color', icon: <Palette size={18} /> },
    { page: Page.Design, label: 'New Design', icon: <Shirt size={18} /> },
    { page: Page.Pattern, label: 'Pattern', icon: <DraftingCompass size={18} /> },
    { page: Page.ThreeDVisualization, label: '3D Visualization', icon: <Box size={18} /> },
    { page: Page.FashionCreator, label: 'Create Your Fashion', icon: <Wand2 size={18} /> },
];

const Header: React.FC<HeaderProps> = ({ onNavigate }) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToolClick = (page: Page) => {
      onNavigate(page);
      setIsDropdownOpen(false);
  }

  return (
    <header className="sticky top-0 z-40 w-full bg-gray-900/80 backdrop-blur-sm border-b border-gray-700/50">
      <div className="container mx-auto px-4 h-20 flex items-center justify-between">
        <div 
          className="flex items-center gap-3 cursor-pointer"
          onClick={() => onNavigate(Page.Home)}
        >
          <Sparkles className="text-indigo-400" size={28} />
          <h1 className="text-xl font-bold tracking-tight text-white hidden sm:block">
            Garment Design AI Studio
          </h1>
        </div>
        
        <div className="flex items-center gap-4">
            <nav className="hidden md:flex items-center gap-2">
                <button
                    onClick={() => onNavigate(Page.Home)}
                    className="px-4 py-2 text-sm font-medium text-gray-300 hover:text-white hover:bg-gray-800 rounded-md transition-colors"
                >
                    Home
                </button>
                <div className="relative" ref={dropdownRef}>
                    <button
                        onClick={() => setIsDropdownOpen(prev => !prev)}
                        className="px-4 py-2 text-sm font-medium text-gray-300 hover:text-white hover:bg-gray-800 rounded-md flex items-center gap-1 transition-colors"
                    >
                        Tools <ChevronDown size={16} className={`transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isDropdownOpen && (
                        <div className="absolute right-0 mt-2 w-64 bg-gray-800 border border-gray-700 rounded-lg shadow-xl py-2">
                            {tools.map(tool => (
                                <a
                                    key={tool.page}
                                    href="#"
                                    onClick={(e) => { e.preventDefault(); handleToolClick(tool.page); }}
                                    className="flex items-center gap-3 px-4 py-2 text-sm text-gray-300 hover:bg-indigo-600 hover:text-white"
                                >
                                    {tool.icon}
                                    <span>{tool.label}</span>
                                </a>
                            ))}
                        </div>
                    )}
                </div>
            </nav>
        </div>
      </div>
    </header>
  );
};

export default Header;