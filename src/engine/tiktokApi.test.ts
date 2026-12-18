import { describe, expect, it } from 'bun:test';
import {
  extractTikTokUrl,
  normalizeTikWmResponse,
  resolveTikTokUrl,
} from './tiktokApi';

describe('extractTikTokUrl', () => {
  it('extracts standard, mobile, and short TikTok URLs from share text', () => {
    expect(
      extractTikTokUrl('Check out this video! https://vm.tiktok.com/ZM8abc123/!'),
    ).toBe('https://vm.tiktok.com/ZM8abc123/');

    expect(
      extractTikTokUrl('  https://www.tiktok.com/@creator/video/7312345678901234567?is_from_webapp=1  '),
    ).toBe('https://www.tiktok.com/@creator/video/7312345678901234567?is_from_webapp=1');

    expect(extractTikTokUrl('https://vt.tiktok.com/ZSNxyz789/')).toBe(
      'https://vt.tiktok.com/ZSNxyz789/',
    );
  });

  it('returns null for non-TikTok URLs or empty input', () => {
    expect(extractTikTokUrl('')).toBeNull();
    expect(extractTikTokUrl('https://youtube.com/watch?v=123')).toBeNull();
  });
});

describe('normalizeTikWmResponse', () => {
  it('normalizes a video response and resolves relative URLs', () => {
    const result = normalizeTikWmResponse({
      code: 0,
      data: {
        id: '7312345',
        title: 'Cool clip',
        duration: 14,
        play: '/video/media/play/7312345.mp4',
        hdplay: 'https://cdn.example.com/hd.mp4',
        hd_size: 5_200_000,
        size: 2_100_000,
        music: '/music/7312345.mp3',
        origin_cover: '/cover/7312345.jpg',
        author: {
          nickname: 'Jane',
          unique_id: 'janedoe',
          avatar: '/avatar/jane.jpg',
        },
      },
    });

    expect(result.kind).toBe('video');
    expect(result.hdUrl).toBe('https://cdn.example.com/hd.mp4');
    expect(result.sdUrl).toBe('https://www.tikwm.com/video/media/play/7312345.mp4');
    expect(result.musicUrl).toBe('https://www.tikwm.com/music/7312345.mp3');
    expect(result.author.uniqueId).toBe('janedoe');
    expect(result.images).toEqual([]);
  });

  it('normalizes a photo slideshow response', () => {
    const result = normalizeTikWmResponse({
      code: 0,
      data: {
        id: '998877',
        title: 'Photo dump',
        images: [
          'https://cdn.example.com/img1.jpg',
          'https://cdn.example.com/img2.jpg',
        ],
        music: 'https://cdn.example.com/sound.mp3',
        author: { nickname: 'PhotoGuy', unique_id: 'photoguy', avatar: '' },
      },
    });

    expect(result.kind).toBe('images');
    expect(result.images.length).toBe(2);
    expect(result.cover).toBe('https://cdn.example.com/img1.jpg');
  });

  it('throws on API error codes', () => {
    expect(() => normalizeTikWmResponse({ code: -1, msg: 'Video not found' })).toThrow(
      'Video not found',
    );
  });
});

describe('resolveTikTokUrl', () => {
  it('calls the configured endpoint with encoded URL and hd=1', async () => {
    let calledUrl = '';
    const mockFetch = (async (input: string | URL | Request) => {
      calledUrl = String(input);
      return new Response(
        JSON.stringify({
          code: 0,
          data: {
            id: '123',
            title: 'Test',
            play: 'https://cdn.example.com/v.mp4',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const res = await resolveTikTokUrl('https://vm.tiktok.com/ZMtest/', {
      apiEndpoint: 'https://api.example.com/resolve',
      fetchImpl: mockFetch,
    });

    expect(calledUrl).toBe(
      'https://api.example.com/resolve?url=https%3A%2F%2Fvm.tiktok.com%2FZMtest%2F&hd=1',
    );
    expect(res.sdUrl).toBe('https://cdn.example.com/v.mp4');
  });
});
