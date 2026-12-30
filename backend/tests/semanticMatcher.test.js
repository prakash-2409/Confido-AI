jest.mock('axios');
const axios = require('axios');
const { matchSemantically, _localJSAlternativeMatch } = require('../src/services/semanticMatcher');

describe('semanticMatcher', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('returns zeros for blank or whitespace inputs without calling ML service', async () => {
        const result = await matchSemantically('   ', '   ', ['FastAPI']);
        expect(axios.post).not.toHaveBeenCalled();
        expect(result).toEqual({
            semantic_match_pct: 0,
            exact_match_pct: 0,
            hidden_skills: [],
            alternative_skills: {}
        });
    });

    test('returns zero scores for unrelated text with no synonym matches', () => {
        const result = _localJSAlternativeMatch(
            'botany greenhouse watering schedules',
            'kubernetes terraform distributed consensus',
            ['botany']
        );
        expect(result.exact_match_pct).toBe(0);
        expect(result.semantic_match_pct).toBe(0);
        expect(result.hidden_skills).toEqual([]);
        expect(result.alternative_skills).toEqual({});
    });

    test('maps supported synonym equivalents within bounded finite range', () => {
        const result = _localJSAlternativeMatch(
            'Built services with FastAPI and PostgreSQL',
            'Looking for REST APIs and SQL experience',
            ['FastAPI', 'PostgreSQL']
        );
        expect(result.alternative_skills).toEqual({
            'rest apis': 'FastAPI',
            sql: 'PostgreSQL'
        });
        expect(Number.isFinite(result.exact_match_pct)).toBe(true);
        expect(Number.isFinite(result.semantic_match_pct)).toBe(true);
        expect(result.semantic_match_pct).toBeGreaterThanOrEqual(0);
        expect(result.semantic_match_pct).toBeLessThanOrEqual(100);
    });

    test('falls back deterministically when ML service is unavailable', async () => {
        axios.post.mockRejectedValueOnce(new Error('ECONNREFUSED'));
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

        const result = await matchSemantically(
            'Developed interfaces using React',
            'Seeking frontend development skills',
            ['React']
        );

        expect(result.alternative_skills['frontend development']).toBe('React');
        expect(result.semantic_match_pct).toBeGreaterThanOrEqual(0);
        expect(result.semantic_match_pct).toBeLessThanOrEqual(100);
        warnSpy.mockRestore();
    });

    test.each([
        ['NaN', { semantic_match_pct: NaN, exact_match_pct: 50 }],
        ['Infinity', { semantic_match_pct: Infinity, exact_match_pct: 50 }],
        ['-Infinity', { semantic_match_pct: 60, exact_match_pct: -Infinity }],
        ['boolean', { semantic_match_pct: true, exact_match_pct: false }],
        ['string', { semantic_match_pct: '85', exact_match_pct: '40' }],
        ['null', { semantic_match_pct: null, exact_match_pct: 40 }],
        ['missing', { exact_match_pct: 40 }],
        ['malformed non-object', 'not-an-object'],
        ['array payload', [80, 40]]
    ])('falls back to deterministic JS match when ML response has %s scores', async (_label, invalidData) => {
        axios.post.mockResolvedValueOnce({ data: invalidData });
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

        const resume = 'Developed interfaces using React';
        const jd = 'Seeking frontend development skills';
        const skills = ['React'];
        const expected = _localJSAlternativeMatch(resume, jd, skills);

        const result = await matchSemantically(resume, jd, skills);

        expect(result).toEqual(expected);
        expect(warnSpy).toHaveBeenCalled();
        warnSpy.mockRestore();
    });

    test('clamps valid finite ML scores to [0, 100]', async () => {
        axios.post.mockResolvedValueOnce({
            data: {
                semantic_match_pct: 120,
                exact_match_pct: -5,
                hidden_skills: ['Mapped React to frontend development', 123],
                alternative_skills: { 'frontend development': 'React' }
            }
        });

        const result = await matchSemantically('React dev', 'frontend development', ['React']);

        expect(result).toEqual({
            semantic_match_pct: 100,
            exact_match_pct: 0,
            hidden_skills: ['Mapped React to frontend development'],
            alternative_skills: { 'frontend development': 'React' }
        });
    });
});
