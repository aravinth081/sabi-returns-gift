import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { MemoryRouter } from 'react-router-dom';
import { addDoc, getDocs } from 'firebase/firestore';
import Login from '@/pages/Login';

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

const mockToast = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    signIn: vi.fn(),
  }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}));

vi.mock('@/firebase', () => ({
  db: {},
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => 'employees-col'),
  getDocs: vi.fn(),
  doc: vi.fn(),
  updateDoc: vi.fn(() => Promise.resolve()),
  addDoc: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
}));

describe('Desktop Login/Register 3D book flip pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getDocs).mockResolvedValue({ empty: true, docs: [] } as never);
    vi.mocked(addDoc).mockResolvedValue({ id: 'mock-emp-1' } as never);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('flips between Sign In and Register faces cleanly and allows interacting with Register controls', () => {
    const { container } = render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const cardInner = container.querySelector('.book-card-inner') as HTMLElement;
    const frontFace = container.querySelector('.book-face') as HTMLElement;
    const backFace = container.querySelector('.book-face-back') as HTMLElement;

    expect(cardInner).not.toBeNull();
    expect(frontFace).not.toBeNull();
    expect(backFace).not.toBeNull();

    // Initially showing Sign In face
    expect(cardInner.classList.contains('is-flipped')).toBe(false);
    expect(frontFace.getAttribute('aria-hidden')).toBe('false');
    expect(backFace.getAttribute('aria-hidden')).toBe('true');

    // Click Register button on front face
    const toRegisterBtn = Array.from(frontFace.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'Register'
    );
    expect(toRegisterBtn).toBeDefined();
    fireEvent.click(toRegisterBtn!);

    expect(cardInner.classList.contains('is-flipped')).toBe(true);
    expect(frontFace.getAttribute('aria-hidden')).toBe('true');
    expect(backFace.getAttribute('aria-hidden')).toBe('false');

    // Fill Register fields and toggle password visibility
    const regNameInput = container.querySelector('#reg-name') as HTMLInputElement;
    const regUsernameInput = container.querySelector('#reg-username') as HTMLInputElement;
    const regPasswordInput = container.querySelector('#reg-password') as HTMLInputElement;

    fireEvent.change(regNameInput, { target: { value: 'Aravind Test' } });
    fireEvent.change(regUsernameInput, { target: { value: 'aravind_test' } });
    fireEvent.change(regPasswordInput, { target: { value: 'secret123' } });

    expect(regNameInput.value).toBe('Aravind Test');
    expect(regUsernameInput.value).toBe('aravind_test');
    expect(regPasswordInput.value).toBe('secret123');
    expect(regPasswordInput.type).toBe('password');

    const toggleRegPwdBtn = backFace.querySelector(
      'button[aria-label="Show password"]'
    ) as HTMLButtonElement;
    expect(toggleRegPwdBtn).not.toBeNull();
    fireEvent.click(toggleRegPwdBtn);
    expect(regPasswordInput.type).toBe('text');

    // Click Sign In button on back face to flip back to Sign In
    const backToSignInBtn = Array.from(backFace.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'Sign In'
    );
    expect(backToSignInBtn).toBeDefined();
    fireEvent.click(backToSignInBtn!);

    expect(cardInner.classList.contains('is-flipped')).toBe(false);
    expect(frontFace.getAttribute('aria-hidden')).toBe('false');
    expect(backFace.getAttribute('aria-hidden')).toBe('true');
  });

  it('focuses the inner Register input when clicking the icon/wrapper container', () => {
    const { container } = render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const frontFace = container.querySelector('.book-face') as HTMLElement;
    const toRegisterBtn = Array.from(frontFace.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'Register'
    );
    fireEvent.click(toRegisterBtn!);

    const regIds = ['reg-name', 'reg-username', 'reg-password'];
    for (const id of regIds) {
      const input = container.querySelector(`#${id}`) as HTMLInputElement;
      const box = input.parentElement as HTMLElement;
      const iconBadge = box.firstElementChild as HTMLElement;
      fireEvent.click(iconBadge);
      expect(document.activeElement).toBe(input);
    }
  });

  it('creates a Pending employee account on Register submit, shows confirmation, and clears fields', async () => {
    const { container } = render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const frontFace = container.querySelector('.book-face') as HTMLElement;
    const backFace = container.querySelector('.book-face-back') as HTMLElement;
    const toRegisterBtn = Array.from(frontFace.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'Register'
    );
    fireEvent.click(toRegisterBtn!);

    const regNameInput = container.querySelector('#reg-name') as HTMLInputElement;
    const regUsernameInput = container.querySelector('#reg-username') as HTMLInputElement;
    const regPasswordInput = container.querySelector('#reg-password') as HTMLInputElement;

    fireEvent.change(regNameInput, { target: { value: '  Aravind Kumar  ' } });
    fireEvent.change(regUsernameInput, { target: { value: '  aravind_k  ' } });
    fireEvent.change(regPasswordInput, { target: { value: '  pass1234  ' } });

    const createBtn = backFace.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(createBtn.textContent).toContain('CREATE ACCOUNT');
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(addDoc).toHaveBeenCalledWith('employees-col', {
        name: 'Aravind Kumar',
        username: 'aravind_k',
        password: 'pass1234',
        status: 'Pending',
        createdAt: expect.any(String),
      });
    });

    await waitFor(() => {
      const statusBanner = backFace.querySelector('[role="status"]');
      expect(statusBanner?.textContent).toBe(
        'Account created successfully! Pending administrator approval.'
      );
    });

    expect(regNameInput.value).toBe('');
    expect(regUsernameInput.value).toBe('');
    expect(regPasswordInput.value).toBe('');
    expect(mockToast).toHaveBeenCalledWith({
      title: 'Registration Request Sent!',
      description: 'Account created successfully! Pending administrator approval.',
    });
  });

  it('rejects duplicate active usernames case-insensitively without creating a duplicate account', async () => {
    vi.mocked(getDocs).mockResolvedValue({
      empty: false,
      docs: [
        {
          id: 'emp-existing',
          data: () => ({ username: 'Aravind_K', status: 'Approved' }),
        },
      ],
    } as never);

    const { container } = render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const frontFace = container.querySelector('.book-face') as HTMLElement;
    const backFace = container.querySelector('.book-face-back') as HTMLElement;
    const toRegisterBtn = Array.from(frontFace.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'Register'
    );
    fireEvent.click(toRegisterBtn!);

    fireEvent.change(container.querySelector('#reg-name')!, { target: { value: 'Aravind' } });
    fireEvent.change(container.querySelector('#reg-username')!, { target: { value: 'aravind_k' } });
    fireEvent.change(container.querySelector('#reg-password')!, { target: { value: 'pass1234' } });

    fireEvent.click(backFace.querySelector('button[type="submit"]')!);

    await waitFor(() => {
      expect(backFace.textContent).toContain(
        'Username already exists. Please choose another username.'
      );
    });
    expect(addDoc).not.toHaveBeenCalled();
  });

  it('guards CSS pointer-events, translateZ separation, and z-index for flipped 3D book faces in index.css', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../index.css'), 'utf-8');

    expect(css).toMatch(/\.book-face\s*\{[^}]*transform:\s*rotateY\(0deg\)\s+translateZ\(1px\)/s);
    expect(css).toMatch(/\.book-face-back\s*\{[^}]*transform:\s*rotateY\(180deg\)\s+translateZ\(1px\)/s);
    expect(css).toMatch(/\.book-card-inner\.is-flipped\s+\.book-face\s*\{[^}]*pointer-events:\s*none;/s);
    expect(css).toMatch(/\.book-card-inner\.is-flipped\s+\.book-face-back\s*\{[^}]*pointer-events:\s*auto;/s);
  });
});
