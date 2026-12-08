// @vitest-environment jsdom
// T-59 : SecretCard. Contenu caché par défaut (absent du DOM), révélation par appui long,
// bouton « Cacher » pour le masquer de nouveau.
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SecretCard, HOLD_MS } from '../../ui-commun/src/SecretCard.jsx';

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const cover = () => screen.getByRole('button', { name: /Maintenez appuyé pour révéler/ });

describe('SecretCard', () => {
  it('le contenu est caché par défaut : il n’est pas dans la page', () => {
    render(<SecretCard title="Votre mot">girafe</SecretCard>);
    expect(screen.getByRole('region', { name: 'Votre mot' })).toBeTruthy();
    expect(screen.queryByText('girafe')).toBeNull();
    expect(document.body.textContent).not.toContain('girafe');
    expect(screen.queryByRole('button', { name: 'Cacher' })).toBeNull();
    expect(cover().getAttribute('aria-label')).toBe('Votre mot masqué. Maintenez appuyé pour révéler.');
  });

  it('un appui bref ne révèle rien', () => {
    render(<SecretCard>girafe</SecretCard>);
    fireEvent.pointerDown(cover());
    expect(screen.getByText('Continuez d’appuyer…')).toBeTruthy();
    act(() => vi.advanceTimersByTime(HOLD_MS - 100));
    fireEvent.pointerUp(cover());
    act(() => vi.advanceTimersByTime(HOLD_MS));
    expect(screen.queryByText('girafe')).toBeNull();
    expect(screen.getByText('Maintenez appuyé pour révéler')).toBeTruthy();
  });

  it('un doigt qui quitte la carte annule la révélation', () => {
    render(<SecretCard>girafe</SecretCard>);
    fireEvent.pointerDown(cover());
    fireEvent.pointerLeave(cover());
    act(() => vi.advanceTimersByTime(HOLD_MS * 2));
    expect(screen.queryByText('girafe')).toBeNull();
  });

  it('un appui long révèle le contenu, puis « Cacher » le masque de nouveau', () => {
    const onReveal = vi.fn();
    const onHide = vi.fn();
    render(
      <SecretCard title="Votre mot" onReveal={onReveal} onHide={onHide}>
        girafe
      </SecretCard>
    );
    fireEvent.pointerDown(cover());
    act(() => vi.advanceTimersByTime(HOLD_MS));
    expect(screen.getByText('girafe')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Votre mot (visible)' })).toBeTruthy();
    expect(onReveal).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cacher' }));
    expect(screen.queryByText('girafe')).toBeNull();
    expect(onHide).toHaveBeenCalledTimes(1);
    expect(cover()).toBeTruthy();
  });

  it('au clavier : Espace maintenu révèle, relâché trop tôt ne révèle pas', () => {
    render(<SecretCard holdMs={300}>girafe</SecretCard>);
    fireEvent.keyDown(cover(), { key: ' ' });
    fireEvent.keyUp(cover(), { key: ' ' });
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText('girafe')).toBeNull();

    fireEvent.keyDown(cover(), { key: 'Enter' });
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByText('girafe')).toBeTruthy();
  });

  it('la durée d’appui se règle par holdMs', () => {
    render(<SecretCard holdMs={1500}>girafe</SecretCard>);
    fireEvent.pointerDown(cover());
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText('girafe')).toBeNull();
    act(() => vi.advanceTimersByTime(500));
    expect(screen.getByText('girafe')).toBeTruthy();
  });
});
