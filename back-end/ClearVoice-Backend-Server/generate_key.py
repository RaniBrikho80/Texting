import secrets

def generate_encryption_key(length_bytes=32):
    """Generates a cryptographically secure random hex string."""
    return secrets.token_hex(length_bytes)

if __name__ == "__main__":
    key = generate_encryption_key()
    print("Generated Encryption Key:")
    print(key)
    print("\nPlease select and copy the key manually.")