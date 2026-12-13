#!/usr/bin/env python3
"""Validate the source catalog and regenerate its synchronous browser data.

Run before build_miniapp.py when equipment/library.json changes.
Stable equipment/exercise IDs must never be renamed or reused.
"""
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT.parent / '06_web-version' / 'gym-ui-kit-audited' / 'equipment'
sys.path.insert(0, str(SOURCE.parent))
from equipment.server import image_info


def image_slots(row):
    """Use the same source on the cover and detail page in both themes."""
    slug = row['slug']
    photo = row.get('photo')
    if photo:
        assert row['imageKind'] == 'photo' and photo == f'equipment/silver/{slug}.webp'
        mime, _, width, height = image_info((SOURCE.parent / photo).read_bytes())
        assert mime == 'image/webp'
    else:
        # The original illustrations remain addressable for previously saved instances.
        assert row.get('retired') and row['imageKind'] == 'illustration'
        mime, width, height = 'image/svg+xml', 800, 450
    for screen in ('overview', 'detail'):
        for theme in ('black', 'white'):
            url = photo or f'equipment/illustrations/{slug}-{theme}.svg?v=2'
            assert (SOURCE.parent / url.split('?')[0]).is_file(), url
            yield {
                'key': f'{slug}/{screen}/{theme}', 'label': row['name'],
                'machine': slug, 'screen': screen, 'theme': theme,
                'defaultUrl': url, 'width': width, 'height': height, 'mime': mime,
                'role': 'primary', 'recommendedWidth': 1600,
                'recommendedHeight': 720 if screen == 'overview' else 900,
            }


def main():
    data = json.loads((SOURCE / 'library.json').read_text())
    assert data['schema'] == 1
    equipment = {row['id']: row for row in data['equipment']}
    exercises = {row['id']: row for row in data['exercises']}
    assert len(equipment) == len(data['equipment']), 'Duplicate equipment ID'
    assert len(exercises) == len(data['exercises']), 'Duplicate exercise ID'
    for row in equipment.values():
        assert row['id'] == 'equipment:' + row['slug']
        assert row['exerciseIds'] == [ex['id'] for ex in exercises.values() if ex['equipmentId'] == row['id']]
        assert row['exerciseIds']
        has_active_exercise = any(not exercises[key].get('retired') for key in row['exerciseIds'])
        assert has_active_exercise == (not row.get('retired')), row['id']
    for row in exercises.values():
        assert row['id'].startswith('exercise:') and row['equipmentId'] in equipment
    assert sorted(row['legacySeedId'] for row in exercises.values() if 'legacySeedId' in row) == list(range(1, 10))
    catalog = {'schema': 1, 'slots': [slot for row in equipment.values() for slot in image_slots(row)]}
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    (SOURCE / 'library-data.js').write_text('/* Generated from library.json. IDs are permanent; display names are editable. */\nwindow.GymMachineLibraryData=' + payload + ';\n')
    registry = {'schema': 1, 'note': 'Идентификаторы оборудования связаны с каталогом library.json. Название не определяет принадлежность личной записи.',
                'machines': [{key: row[key] for key in ('slug', 'id', 'name', 'group', 'retired') if key in row}
                             for row in equipment.values()]}
    (SOURCE / 'machines.json').write_text(json.dumps(registry, ensure_ascii=False, indent=2) + '\n')
    (SOURCE / 'catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'equipment': sum(not row.get('retired') for row in equipment.values()),
                      'exercises': sum(not row.get('retired') for row in exercises.values())}))


if __name__ == '__main__':
    main()
