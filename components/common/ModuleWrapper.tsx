
import React from 'react';
import { Lock } from 'lucide-react';
import Button from './Button';

interface LimitReachedModalProps {
  onClose: () => void;
}

export const LimitReachedModal: React.FC<LimitReachedModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 bg-gray-900/80 backdrop-blur-sm z-50 flex items-center justify-center">
      <div className="bg-gray-800 rounded-xl shadow-2xl border border-gray-700 w-full max-w-md p-8 text-center">
        <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-indigo-500 mb-6">
          <Lock className="h-8 w-8 text-white" />
        </div>
        <h3 className="text-2xl font-bold text-white mb-4">You've Reached Your Limit</h3>
        <p className="text-gray-400 mb-8">
          You have used all 10 of your free image generations. To continue creating amazing designs, please upgrade to a paid plan.
        </p>
        <div className="flex flex-col gap-4">
            <Button onClick={() => alert('This is a demo. In a real app, you would be redirected to a payment page.')}>
                Upgrade Now
            </Button>
            <Button variant="secondary" onClick={onClose}>
                Maybe Later
            </Button>
        </div>
      </div>
    </div>
  );
};
