"""Content-aware widening (seam insertion) for the scene 6 memory plates.

widen(img, extra, protect) duplicates `extra` low-energy vertical seams so the
picture gets wider without stretching the protected subject (Echo, the egg, the book).
Seams are found on a copy by successive removal and then inserted all at once;
a large widening is done in rounds so one seam is not repeated many times.
"""
import numpy as np
import cv2


def energy_map(rgb, protect):
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
    gray = cv2.GaussianBlur(gray, (0, 0), 1.2)
    gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    e = np.abs(gx) + np.abs(gy)
    # colour edges too (pastel watercolour has weak luminance edges)
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    for c in (1, 2):
        ch = cv2.GaussianBlur(lab[:, :, c], (0, 0), 1.2)
        e += 0.6 * (np.abs(cv2.Sobel(ch, cv2.CV_32F, 1, 0, ksize=3)) + np.abs(cv2.Sobel(ch, cv2.CV_32F, 0, 1, ksize=3)))
    e = cv2.GaussianBlur(e, (0, 0), 2.0)
    if protect is not None:
        e = e + protect.astype(np.float32) * 4000.0
    return e


def find_seam(e):
    H, W = e.shape
    M = e.astype(np.float64).copy()
    back = np.zeros((H, W), np.int8)
    inf = np.array([np.inf])
    cols = np.arange(W)
    for i in range(1, H):
        prev = M[i - 1]
        stack = np.vstack([np.concatenate([inf, prev[:-1]]), prev, np.concatenate([prev[1:], inf])])
        k = np.argmin(stack, axis=0)
        M[i] += stack[k, cols]
        back[i] = k - 1
    seam = np.empty(H, np.int64)
    seam[-1] = int(np.argmin(M[-1]))
    for i in range(H - 1, 0, -1):
        seam[i - 1] = seam[i] + back[i, seam[i]]
    return seam


def remove(arr, seam):
    H, W = arr.shape[:2]
    keep = np.ones((H, W), bool)
    keep[np.arange(H), seam] = False
    if arr.ndim == 3:
        return arr[keep].reshape(H, W - 1, arr.shape[2])
    return arr[keep].reshape(H, W - 1)


def insert_round(rgb, extra, protect, recompute_every=1):
    H, W = rgb.shape[:2]
    work = rgb.copy()
    prot = protect.copy() if protect is not None else np.zeros((H, W), np.float32)
    idx = np.tile(np.arange(W), (H, 1))
    chosen = []  # original column per row, per seam
    e = energy_map(work, prot)
    for n in range(extra):
        seam = find_seam(e)
        chosen.append(idx[np.arange(H), seam].copy())
        work = remove(work, seam)
        prot = remove(prot, seam)
        idx = remove(idx, seam)
        e = remove(e, seam)
        # recompute energy in a band around the seam (cheap and keeps seams spread out)
        lo = max(0, int(seam.min()) - 6)
        hi = min(work.shape[1], int(seam.max()) + 6)
        band = energy_map(work[:, max(0, lo - 8):min(work.shape[1], hi + 8)], prot[:, max(0, lo - 8):min(work.shape[1], hi + 8)])
        off = lo - max(0, lo - 8)
        e[:, lo:hi] = band[:, off:off + (hi - lo)]
        # discourage re-using the same neighbourhood: raise energy next to the removed seam
        rows = np.arange(H)
        for d in (-1, 0):
            c = np.clip(seam + d, 0, work.shape[1] - 1)
            e[rows, c] += 25.0
    chosen = np.array(chosen)  # extra x H
    out = np.empty((H, W + extra, 3), np.float32)
    src = rgb.astype(np.float32)
    for i in range(H):
        cols = np.sort(chosen[:, i])
        counts = np.ones(W, np.int64)
        counts[cols] += 1
        row = np.repeat(src[i], counts, axis=0)
        # the duplicated pixel becomes the mean of the seam pixel and its right neighbour
        pos = np.cumsum(counts) - 1  # index of the last copy of each source column
        dup = pos[cols]
        right = np.clip(cols + 1, 0, W - 1)
        row[dup] = 0.5 * (src[i, cols] + src[i, right])
        out[i] = row
    return np.clip(out, 0, 255).astype(np.uint8), chosen


def widen(rgb, extra, protect=None, rounds=None):
    """Return rgb widened by `extra` columns. protect: HxW float mask (1 = keep)."""
    W = rgb.shape[1]
    if rounds is None:
        rounds = max(1, int(np.ceil(extra / (0.24 * W))))
    out = rgb
    prot = protect
    left = extra
    for r in range(rounds):
        n = int(round(left / (rounds - r)))
        out, chosen = insert_round(out, n, prot)
        if prot is not None:
            # carry the protection mask through the same insertion
            H, Wp = prot.shape
            new = np.empty((H, Wp + n), np.float32)
            for i in range(H):
                counts = np.ones(Wp, np.int64)
                counts[np.sort(chosen[:, i])] += 1
                new[i] = np.repeat(prot[i], counts)
            prot = new
        left -= n
    return out
