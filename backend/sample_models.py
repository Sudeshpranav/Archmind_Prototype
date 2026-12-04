#!/usr/bin/env python3
"""
ArchMind AI — Parametric Binary STL Architectural Model Generator.

Generates geometrically valid, watertight, multi-volume architectural binary STL
meshes (with outward-facing triangle normals) for testing and demonstrating the
end-to-end STL upload -> 3D rendering -> geometry extraction -> AI prediction
workflow. All coordinates are in meters (Z-up architectural convention).
"""

import math
import struct
import sys
from typing import List, Tuple

Vec3 = Tuple[float, float, float]
Tri = Tuple[Vec3, Vec3, Vec3]


def _box_triangles(
    x0: float,
    y0: float,
    z0: float,
    x1: float,
    y1: float,
    z1: float,
) -> List[Tri]:
    """Return 12 outward-wound triangles for an axis-aligned solid box."""
    p000 = (x0, y0, z0)
    p100 = (x1, y0, z0)
    p110 = (x1, y1, z0)
    p010 = (x0, y1, z0)
    p001 = (x0, y0, z1)
    p101 = (x1, y0, z1)
    p111 = (x1, y1, z1)
    p011 = (x0, y1, z1)

    return [
        # Bottom (-Z)
        (p000, p010, p110),
        (p000, p110, p100),
        # Top (+Z)
        (p001, p101, p111),
        (p001, p111, p011),
        # Front (-Y)
        (p000, p100, p101),
        (p000, p101, p001),
        # Back (+Y)
        (p010, p011, p111),
        (p010, p111, p110),
        # Left (-X)
        (p000, p001, p011),
        (p000, p011, p010),
        # Right (+X)
        (p100, p110, p111),
        (p100, p111, p101),
    ]


def _compute_normal(v0: Vec3, v1: Vec3, v2: Vec3) -> Vec3:
    ux, uy, uz = v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]
    vx, vy, vz = v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]
    nx = uy * vz - uz * vy
    ny = uz * vx - ux * vz
    nz = ux * vy - uy * vx
    mag = math.sqrt(nx * nx + ny * ny + nz * nz)
    if mag < 1e-12:
        return (0.0, 0.0, 1.0)
    return (nx / mag, ny / mag, nz / mag)


def _pack_binary_stl(header_label: str, triangles: List[Tri]) -> bytes:
    header_bytes = header_label.encode("ascii", errors="ignore")[:80].ljust(80, b"\x00")
    chunks = [header_bytes, struct.pack("<I", len(triangles))]
    for v0, v1, v2 in triangles:
        n = _compute_normal(v0, v1, v2)
        chunks.append(
            struct.pack(
                "<12fH",
                n[0],
                n[1],
                n[2],
                v0[0],
                v0[1],
                v0[2],
                v1[0],
                v1[1],
                v1[2],
                v2[0],
                v2[1],
                v2[2],
                0,
            )
        )
    return b"".join(chunks)


SAMPLE_CATALOG = {
    "courtyard_villa": {
        "id": "courtyard_villa",
        "name": "Courtyard Residence (G+1)",
        "category": "Residential",
        "filename": "archmind_courtyard_residence.stl",
        "description": "Two-story L-plan concrete residence with cantilevered upper wing, roof parapet, and entry plinth.",
        "recommended_foundation_depth": 1.6,
        "recommended_wall_thickness": 200,
        "recommended_soil_stability": "moderate",
    },
    "midrise_tower": {
        "id": "midrise_tower",
        "name": "Commercial Mid-Rise (G+4)",
        "category": "Commercial",
        "filename": "archmind_commercial_midrise.stl",
        "description": "Five-story structural frame with ground podium, stepped upper floors, stair core, and rooftop mechanical room.",
        "recommended_foundation_depth": 2.8,
        "recommended_wall_thickness": 230,
        "recommended_soil_stability": "strong",
    },
    "stepped_pavilion": {
        "id": "stepped_pavilion",
        "name": "Civic Research Center (G+2)",
        "category": "Institutional",
        "filename": "archmind_civic_research_center.stl",
        "description": "Three-story tiered institutional complex with dual wings, recessed courtyard bridge, and cantilevered roof deck.",
        "recommended_foundation_depth": 2.2,
        "recommended_wall_thickness": 200,
        "recommended_soil_stability": "moderate",
    },
}


def build_sample_stl(model_id: str) -> bytes:
    tris: List[Tri] = []

    if model_id == "courtyard_villa":
        # Ground plinth & primary south wing (18m x 8.5m x 3.4m)
        tris.extend(_box_triangles(-9.0, -7.0, 0.0, 9.0, 1.5, 3.4))
        # Ground west wing forming L-plan (7.5m x 5.5m x 3.4m)
        tris.extend(_box_triangles(-9.0, 1.5, 0.0, -1.5, 7.0, 3.4))
        # Entry canopy slab
        tris.extend(_box_triangles(1.5, 1.5, 2.9, 6.5, 4.2, 3.35))
        # Upper floor primary volume (15m x 8.0m x 3.2m)
        tris.extend(_box_triangles(-9.0, -6.8, 3.4, 6.0, 1.2, 6.6))
        # Upper west studio wing
        tris.extend(_box_triangles(-9.0, 1.2, 3.4, -2.2, 6.6, 6.6))
        # Rooftop stair & skylight volume
        tris.extend(_box_triangles(-5.2, -3.5, 6.6, -1.2, 0.5, 7.6))
        # Roof parapet framing accents
        tris.extend(_box_triangles(-9.0, -6.8, 6.6, 6.0, -6.4, 7.1))
        tris.extend(_box_triangles(-9.0, -6.4, 6.6, -8.6, 6.6, 7.1))
        return _pack_binary_stl("ArchMind AI Courtyard Residence G+1 (meters)", tris)

    if model_id == "midrise_tower":
        # Ground podium floor (24m x 18m x 3.8m)
        tris.extend(_box_triangles(-12.0, -9.0, 0.0, 12.0, 9.0, 3.8))
        # Floors 2-4 main structural shaft (20m x 15m x 9.6m, 3 floors @ 3.2m)
        for floor_idx in range(3):
            z_base = 3.8 + floor_idx * 3.2
            tris.extend(_box_triangles(-10.0, -7.5, z_base, 10.0, 7.5, z_base + 2.95))
            # Perimeter floor slab band
            tris.extend(_box_triangles(-10.6, -8.1, z_base + 2.95, 10.6, 8.1, z_base + 3.2))
        # Floor 5 stepped executive floor (17m x 12.5m x 3.4m)
        tris.extend(_box_triangles(-8.5, -6.25, 13.4, 8.5, 6.25, 16.8))
        # Exterior vertical lift/stair core on north flank
        tris.extend(_box_triangles(-3.2, 6.25, 3.8, 3.2, 8.9, 18.6))
        # Rooftop mechanical penthouse
        tris.extend(_box_triangles(-4.5, -3.5, 16.8, 4.5, 3.5, 18.8))
        return _pack_binary_stl("ArchMind AI Commercial Mid-Rise G+4 (meters)", tris)

    if model_id == "stepped_pavilion":
        # Ground east & west gallery wings + central bridge (30m x 18m x 3.6m)
        tris.extend(_box_triangles(-15.0, -9.0, 0.0, -3.5, 9.0, 3.6))
        tris.extend(_box_triangles(3.5, -9.0, 0.0, 15.0, 9.0, 3.6))
        tris.extend(_box_triangles(-3.5, -6.0, 0.0, 3.5, 6.0, 3.6))
        # Second story spanning deck (27m x 15m x 3.4m)
        tris.extend(_box_triangles(-13.5, -7.5, 3.6, 13.5, 7.5, 7.0))
        # Third story recessed research wing (20m x 11m x 3.4m)
        tris.extend(_box_triangles(-10.0, -5.5, 7.0, 10.0, 5.5, 10.4))
        # Cantilevered roof shade canopy
        tris.extend(_box_triangles(-11.2, -6.5, 10.4, 11.2, 6.5, 10.85))
        # Mechanical clerestory ridge
        tris.extend(_box_triangles(-6.0, -2.5, 10.85, 6.0, 2.5, 11.9))
        return _pack_binary_stl("ArchMind AI Civic Research Center G+2 (meters)", tris)

    raise ValueError(f"Unknown sample model ID: {model_id}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.stderr.write("Usage: sample_models.py <model_id>\n")
        sys.exit(1)
    data = build_sample_stl(sys.argv[1])
    sys.stdout.buffer.write(data)
