
import React from 'react';
import { Scissors, Palette, Shirt, DraftingCompass, Wand2, Box, ArrowRight } from 'lucide-react';
import { Page, ModuleProps } from '../types';
import Button from './common/Button';

const tools = [
  {
    page: Page.Embroidery,
    icon: <Scissors className="h-8 w-8 text-indigo-400" />,
    title: 'Embroidery Visualization',
    description: 'Upload a design, pick a fabric color, and generate photorealistic stitched previews and model photoshoots.',
  },
  {
    page: Page.Recolor,
    icon: <Palette className="h-8 w-8 text-indigo-400" />,
    title: 'Fabric Recolor',
    description: 'Upload a garment photo to instantly visualize it in new colors or generate model photoshoots with a specific color.',
  },
  {
    page: Page.Design,
    icon: <Shirt className="h-8 w-8 text-indigo-400" />,
    title: 'New Design from Fabric',
    description: 'Provide an image of a fabric swatch, and let the AI create a completely new and unique garment design.',
  },
  {
    page: Page.Pattern,
    icon: <DraftingCompass className="h-8 w-8 text-indigo-400" />,
    title: 'Intelligent Pattern Making',
    description: 'Transform a garment photo into production-ready 2D pattern pieces and calculate fabric yield for manufacturing.',
  },
  {
    page: Page.ThreeDVisualization,
    icon: <Box className="h-8 w-8 text-indigo-400" />,
    title: '3D Model Visualization',
    description: 'Upload a 3D model file (.glb, .gltf) and generate high-quality, photorealistic studio renders based on your prompts.',
  },
  {
    page: Page.FashionCreator,
    icon: <Wand2 className="h-8 w-8 text-indigo-400" />,
    title: 'Create Your Fashion',
    description: 'Your interactive design co-pilot. Use a chat interface to create and modify designs from scratch in real-time.',
  },
];

const HomePage: React.FC<ModuleProps> = ({ onNavigate }) => {
  return (
    <div className="animate-fade-in-up">
      <section className="text-center mb-16">
        <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tight">
          The Future of <span className="text-indigo-400">Garment Design</span> is Here
        </h1>
        <p className="mt-6 max-w-3xl mx-auto text-lg text-gray-400">
          An AI-powered suite for manufacturers to create, visualize, and prototype new fashion designs instantly. Reduce sampling costs, accelerate time-to-market, and unlock boundless creativity.
        </p>
      </section>

      <section>
        <h2 className="text-3xl font-bold text-center text-white mb-10">Our AI Toolkit</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {tools.map((tool) => (
            <div
              key={tool.page}
              className="bg-gray-800/50 border border-gray-700 rounded-2xl p-8 flex flex-col hover:border-indigo-500/50 hover:shadow-2xl hover:-translate-y-1 transition-all duration-300"
            >
              <div className="flex-shrink-0 mb-4">{tool.icon}</div>
              <h3 className="text-xl font-bold text-white mb-2">{tool.title}</h3>
              <p className="text-gray-400 flex-grow mb-6">{tool.description}</p>
              <Button onClick={() => onNavigate(tool.page)} variant="secondary" className="mt-auto w-full group">
                Launch Tool
                <ArrowRight className="h-4 w-4 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default HomePage;
