import React from 'react';
import { Lock, UserCog, Zap } from 'lucide-react';

interface FeatureNotEnabledProps {
  featureName: string;
  organizationType: string;
  icon?: React.ReactNode;
  videoUrl?: string;
  customMessage?: string;
}

export function FeatureNotEnabled({ featureName, organizationType, icon, videoUrl, customMessage }: FeatureNotEnabledProps) {
  return (
    <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-5xl mx-auto">
        {/* Main Content Card */}
        <div className="bg-gradient-to-br from-white via-blue-50/30 to-indigo-50/50 
                      rounded-3xl border-2 border-blue-100/60 overflow-hidden
                      shadow-[0_20px_60px_rgba(59,130,246,0.15)]
                      hover:shadow-[0_25px_70px_rgba(59,130,246,0.2)]
                      transition-all duration-500">
          
          {/* Video Section */}
      {videoUrl ? (
            <div className="relative">
          <video
            src={videoUrl}
            autoPlay
            loop
            muted
            playsInline
                className="w-full h-auto object-cover"
                style={{ aspectRatio: '16/9' }}
          />
              {/* Gradient Overlay for Better Text Readability */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/10 via-transparent to-transparent"></div>
            </div>
      ) : (
            <div className="p-12 text-center">
              <div className="w-20 h-20 bg-gradient-to-br from-gray-100 to-gray-200 
                           rounded-3xl flex items-center justify-center mx-auto mb-8
                           shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
                {icon || <Lock className="w-10 h-10 text-gray-400" />}
              </div>
            </div>
      )}
          
          {/* Content Section */}
          <div className="px-12 py-16 text-center">
            <div className="max-w-3xl mx-auto">
              
              {/* Feature Title */}
              <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6
                           bg-gradient-to-r from-gray-900 via-blue-900 to-indigo-900 
                           bg-clip-text text-transparent leading-tight">
                {featureName} Not Available
              </h1>
              
              {/* Description */}
              <div className="mb-12">
                <p className="text-xl md:text-2xl text-gray-700 font-medium leading-relaxed">
        {customMessage || (
          <>
                    This powerful feature integration is currently unavailable and requires additional setup to unlock its full potential.
          </>
        )}
                </p>
              </div>
              
              {/* Call-to-Action Area */}
              <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-8 border border-blue-100/50 shadow-lg">
                <div className="flex flex-col md:flex-row items-center justify-center gap-6">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 
                                 rounded-xl flex items-center justify-center shadow-lg">
                      <Zap className="w-6 h-6 text-white" />
                    </div>
                    <div className="text-left">
                      <h3 className="text-lg font-bold text-gray-900">Ready to get started?</h3>
                      <p className="text-sm text-gray-600">Contact your administrator for access</p>
                    </div>
                  </div>
                  
                  <button className="px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 
                                   text-white rounded-xl hover:from-blue-700 hover:to-indigo-700 
                                   transition-all duration-200 shadow-lg hover:shadow-xl
                                   transform hover:-translate-y-0.5 font-semibold text-lg
                                   focus:outline-none focus:ring-2 focus:ring-blue-500/20">
                    Learn More
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}