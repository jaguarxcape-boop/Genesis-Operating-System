import React, { useRef } from 'react';

const OtpInput = ({ length = 4, value = "", onChange, disabled = false }) => {
    const inputRefs = useRef([]);
    
    // Ensure value is an array of correct length
    const otpArray = value.split('').concat(Array(length).fill('')).slice(0, length);

    const handleChange = (e, index) => {
        const char = e.target.value;
        if (char && isNaN(char)) return; // Only allow numbers

        const newOtp = [...otpArray];
        // If they typed something, take the last character typed (in case of multiple)
        newOtp[index] = char ? char.slice(-1) : "";
        const newValue = newOtp.join("");
        onChange(newValue);

        // Auto-focus next input
        if (char && index < length - 1) {
            inputRefs.current[index + 1]?.focus();
        }
    };

    const handlePaste = (e) => {
        e.preventDefault();
        const pasteData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
        if (!pasteData) return;
        
        const newOtp = [...otpArray];
        pasteData.split('').forEach((char, idx) => {
            newOtp[idx] = char;
        });
        
        onChange(newOtp.join(""));
        
        // Focus the next empty box or the last box
        const nextEmptyIndex = newOtp.findIndex(val => val === "");
        if (nextEmptyIndex !== -1) {
            inputRefs.current[nextEmptyIndex]?.focus();
        } else {
            inputRefs.current[length - 1]?.focus();
        }
    };

    const handleKeyDown = (e, index) => {
        if (e.key === "Backspace" && !otpArray[index] && index > 0) {
            inputRefs.current[index - 1]?.focus();
        }
    };

    return (
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginBottom: '16px' }}>
            {otpArray.map((digit, index) => (
                <input
                    key={index}
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    ref={el => inputRefs.current[index] = el}
                    value={digit}
                    onChange={e => handleChange(e, index)}
                    onKeyDown={e => handleKeyDown(e, index)}
                    onPaste={handlePaste}
                    disabled={disabled}
                    style={{
                        width: '48px',
                        height: '56px',
                        textAlign: 'center',
                        fontSize: '24px',
                        fontWeight: 'bold',
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        color: 'var(--text-primary)',
                        outline: 'none',
                        transition: 'all 0.2s ease',
                    }}
                    onFocus={(e) => {
                        e.target.style.borderColor = 'var(--primary-color)';
                        e.target.style.boxShadow = '0 0 0 2px rgba(6, 182, 212, 0.2)';
                    }}
                    onBlur={(e) => {
                        e.target.style.borderColor = 'var(--border-color)';
                        e.target.style.boxShadow = 'none';
                    }}
                />
            ))}
        </div>
    );
};

export default OtpInput;
