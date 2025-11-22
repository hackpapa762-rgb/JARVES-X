import React from 'react';
import { ChatMessage as ChatMessageType, TurnSource } from '../types';

interface Props {
  message: ChatMessageType;
}

const ChatMessage: React.FC<Props> = ({ message }) => {
  const isUser = message.source === TurnSource.USER;

  return (
    <div className={`flex w-full ${isUser ? 'justify-end' : 'justify-start'} mb-4 animate-in fade-in slide-in-from-bottom-2 duration-300`}>
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-3 backdrop-blur-md border ${
          isUser
            ? 'bg-cyan-500/20 border-cyan-500/30 text-cyan-50 rounded-tr-sm'
            : 'bg-purple-600/20 border-purple-500/30 text-purple-50 rounded-tl-sm'
        }`}
      >
        <p className="text-sm font-light leading-relaxed">
          {message.text}
          {!message.isFinal && (
             <span className="inline-block w-1.5 h-4 ml-1 bg-current animate-pulse align-middle"/>
          )}
        </p>
      </div>
    </div>
  );
};

export default ChatMessage;