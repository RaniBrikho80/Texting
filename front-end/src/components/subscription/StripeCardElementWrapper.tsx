import React, { useState, useEffect, useCallback } from 'react';
import { CardElement, useElements } from '@stripe/react-stripe-js';

interface StripeCardElementWrapperProps {
  options: any;
  onChange: (event: any) => void;
  disabled: boolean;
}

const StripeCardElementWrapper: React.FC<StripeCardElementWrapperProps> = React.memo(
  ({ options, onChange, disabled }) => {
    const elements = useElements();
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
      if (elements) {
        const cardElement = elements.getElement(CardElement);
        if (cardElement) {
          setMounted(true);
          console.log('[StripeCardElementWrapper] CardElement successfully mounted.');
        } else {
          setMounted(false);
          console.log('[StripeCardElementWrapper] CardElement not found or unmounted.');
        }
      }
    }, [elements]);

    return (
      <CardElement
        options={options}
        onChange={onChange}
        disabled={disabled}
      />
    );
  }
);

export default StripeCardElementWrapper;