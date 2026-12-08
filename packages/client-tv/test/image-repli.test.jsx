// @vitest-environment jsdom
// T-59 : images avec repli. Si le fichier manque (pas d'adresse, absent ou illisible), l'image de
// remplacement s'affiche et aucune image cassée ne reste à l'écran.
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FallbackImage, PlaceholderArt } from '../../ui-commun/src/FallbackImage.jsx';
import { AssetImage, ItemImage } from '../src/game/media.jsx';

afterEach(cleanup);

describe('FallbackImage (composant commun)', () => {
  it('sans adresse : le remplacement s’affiche, sans balise img', () => {
    const { container } = render(<FallbackImage src={null} alt="Le chalet" />);
    expect(screen.getByRole('img', { name: 'Le chalet (image à venir)' })).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.fallback-image').classList.contains('is-missing')).toBe(true);
  });

  it('fichier manquant : après l’erreur de chargement, le remplacement prend la place de l’image', () => {
    const { container } = render(<FallbackImage src="/images/absente.webp" alt="La cave" />);
    // Pendant le chargement, le remplacement est déjà visible et l'image est cachée.
    expect(container.querySelector('img').hidden).toBe(true);
    expect(screen.getByRole('img', { name: 'La cave (image à venir)' })).toBeTruthy();

    fireEvent.error(container.querySelector('img'));
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: 'La cave (image à venir)' })).toBeTruthy();
    expect(container.querySelector('.fallback-image').classList.contains('is-missing')).toBe(true);
  });

  it('fichier présent : l’image s’affiche et le remplacement disparaît', () => {
    const { container } = render(<FallbackImage src="/images/lac.webp" alt="Le lac" />);
    fireEvent.load(container.querySelector('img'));
    const img = screen.getByRole('img', { name: 'Le lac' });
    expect(img.tagName).toBe('IMG');
    expect(img.hidden).toBe(false);
    expect(screen.queryByRole('img', { name: 'Le lac (image à venir)' })).toBeNull();
  });

  it('une nouvelle adresse est de nouveau tentée après un échec', () => {
    const { container, rerender } = render(<FallbackImage src="/a.webp" alt="Décor" />);
    fireEvent.error(container.querySelector('img'));
    expect(container.querySelector('img')).toBeNull();
    rerender(<FallbackImage src="/b.webp" alt="Décor" />);
    expect(container.querySelector('img').getAttribute('src')).toBe('/b.webp');
  });

  it('accepte un remplacement personnalisé', () => {
    render(<FallbackImage src={null} placeholder={<span>Pas encore d’image</span>} />);
    expect(screen.getByText('Pas encore d’image')).toBeTruthy();
  });

  it('PlaceholderArt sans libellé reste annoncé', () => {
    render(<PlaceholderArt />);
    expect(screen.getByRole('img', { name: 'Image à venir' })).toBeTruthy();
  });
});

describe('images de la télé (media.jsx)', () => {
  it('AssetImage : le repli remplace un fichier introuvable', () => {
    const { container } = render(<AssetImage path="images/absente.webp" fallback={<span>Repli</span>} />);
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Repli')).toBeTruthy();
  });

  it('AssetImage : sans chemin, le repli s’affiche directement', () => {
    const { container } = render(<AssetImage path={null} fallback={<span>Repli</span>} />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Repli')).toBeTruthy();
  });

  it('ItemImage : l’icône d’objet remplace une image manquante', () => {
    const game = { adventure: { id: 'nuit-a-malbrume' } };
    const { container } = render(<ItemImage game={game} imageKey="cle_cave" />);
    const img = container.querySelector('img');
    if (img) fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg.item-icon')).not.toBeNull();
  });
});
