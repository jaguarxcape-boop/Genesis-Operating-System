import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { getPublicSavedPlans } from '../../../utils/publicLessonStorage';
import NotesChatReader from './NotesChatReader';

const SAMPLE_LEARNER_NOTES = {
  doc_type: 'learner_notes',
  _ai_generated: true,
  curriculum_metadata: {
    subject: 'Science',
    level: 'Basic 5',
    strand_name: 'Systems',
    sub_strand_name: 'The Solar System',
    indicator_code: 'B5.3.2.1.1',
    indicator_description: 'Identify the components of the solar system (sun, earth, moon, other planets, satellite).',
  },
  study_notes: {
    topic: 'The Solar System',
    introduction:
      'The Solar System is the family of the Sun and all the objects in space that move around it. In Ghana, you see the Sun rise every morning and the Moon shine at night — both are part of our Solar System.',
    sections: [
      {
        heading: 'The Sun: Our Central Star',
        points: [
          'The Sun is a huge, glowing ball of hot gases at the centre of the Solar System.',
          'It gives Earth the light and heat energy needed for plants to grow, weather to happen, and life to continue.',
          'Its strong gravity holds all the planets in their curved paths called orbits.',
        ],
      },
      {
        heading: 'The Eight Planets in Order',
        points: [
          'Four small, rocky inner planets lie closest to the Sun: Mercury, Venus, Earth, and Mars.',
          'Four giant outer planets lie farther away: Jupiter, Saturn, Uranus, and Neptune.',
          'Memory aid: "My Very Educated Mother Just Served Us Noodles."',
        ],
      },
      {
        heading: 'Moons and Satellites',
        points: [
          'A satellite is any object that orbits a larger object in space.',
          'The Moon is Earth’s natural satellite — it reflects sunlight so it appears bright at night.',
          'Artificial satellites are built by humans for weather forecasts, TV, GPS maps, and mobile phones in Ghana.',
        ],
      },
      {
        heading: 'Common Misconceptions',
        points: [
          'Wrong: The Moon produces its own light. Right: The Moon reflects light from the Sun.',
          'Wrong: The Sun moves around the Earth each day. Right: The Earth spins on its axis and orbits the Sun.',
        ],
      },
    ],
    examples: [
      'A teacher uses a football as the Sun, an orange as Earth, and a marble as the Moon to show how Earth orbits the Sun while the Moon orbits Earth.',
      'When you watch news or a live football match via dish TV in Accra or Kumasi, the signal travels through an artificial satellite orbiting high above Earth.',
    ],
    activity:
      'In pairs, arrange eight small stones or bottle caps in order away from a larger stone representing the Sun. Label each planet and point to the one where we live.',
    key_words: [
      { term: 'Solar System', meaning: 'The Sun and every planet, moon, and object that orbits it.' },
      { term: 'Orbit', meaning: 'The curved path an object follows around a star or planet.' },
      { term: 'Planet', meaning: 'A large round body that orbits the Sun.' },
      { term: 'Satellite', meaning: 'A natural or man-made object that orbits a planet.' },
    ],
    summary:
      'The Solar System centres on the Sun, held together by gravity. Eight planets orbit the Sun in order, while natural moons and man-made satellites orbit planets like Earth.',
    review_questions: [],
  },
};

function findLatestSavedLearnerNote() {
  try {
    const items = getPublicSavedPlans();
    if (!Array.isArray(items)) return null;
    for (const item of items) {
      if (item?.doc_type === 'learner_notes' && item.plan_data) {
        return { planId: item.id || item.plan_id || '', planData: item.plan_data };
      }
      if (item?.plan_data?.doc_type === 'learner_notes') {
        return { planId: item.id || item.plan_id || '', planData: item.plan_data };
      }
      if (item?.data?.doc_type === 'learner_notes') {
        return { planId: item.id || item.plan_id || '', planData: item.data };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export default function NotesChatPreviewPage() {
  const navigate = useNavigate();
  const initialNote = useMemo(() => findLatestSavedLearnerNote(), []);
  const planData = initialNote?.planData || SAMPLE_LEARNER_NOTES;
  const planId = initialNote?.planId || 'sample-b5-solar-system';

  return (
    <NotesChatReader
      planData={planData}
      planId={planId}
      onBack={() => navigate('/create?type=learner_notes')}
      backLabel="New Notes"
      onSwitchToClassic={() => navigate('/create?type=learner_notes')}
    />
  );
}
