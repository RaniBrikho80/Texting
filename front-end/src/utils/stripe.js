import { loadStripe } from '@stripe/stripe-js';

// Stripe publishable key - use test key for development
const stripePromise = loadStripe(
  import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || 
  'pk_test_51RbRmBFy93f5gRY3M8K8zJ9L8vQ2eH4K4zG5xM3vN2fL1wP9sR7tY6uI5oP3qA2sD4fG6hJ8kL0mN9bV5cX7zB8nM4qW' // Fallback test key
);

export default stripePromise;