const axios = require('axios');
const config = require('../config/env');

const _isValidScore = (value) => typeof value === 'number' && Number.isFinite(value);

const _clampScore = (value) => Math.min(100, Math.max(0, value));

/**
 * Perform semantic matching against a job description
 * @param {string} resumeText - Unstructured resume text
 * @param {string} jobDescription - Job description text
 * @param {Array<string>} skills - Extracted candidate skills
 * @returns {Promise<Object>} - Semantic similarity metrics
 */
const matchSemantically = async (resumeText, jobDescription, skills = []) => {
    const safeResume = typeof resumeText === 'string' ? resumeText : '';
    const safeJd = typeof jobDescription === 'string' ? jobDescription : '';
    const safeSkills = Array.isArray(skills) ? skills : [];

    if (!safeResume.trim() || !safeJd.trim()) {
        return {
            semantic_match_pct: 0,
            exact_match_pct: 0,
            hidden_skills: [],
            alternative_skills: {}
        };
    }

    try {
        const response = await axios.post(`${config.mlService.url}/resume/semantic-match`, {
            resume_text: safeResume,
            job_description: safeJd,
            skills: safeSkills
        }, { timeout: 8000 });

        const data = response && response.data;
        if (
            !data ||
            typeof data !== 'object' ||
            Array.isArray(data) ||
            !_isValidScore(data.semantic_match_pct) ||
            !_isValidScore(data.exact_match_pct)
        ) {
            console.warn('⚠️ FastAPI semantic matcher returned invalid scores, falling back to local JS matching.');
            return _localJSAlternativeMatch(safeResume, safeJd, safeSkills);
        }

        return {
            semantic_match_pct: _clampScore(data.semantic_match_pct),
            exact_match_pct: _clampScore(data.exact_match_pct),
            hidden_skills: Array.isArray(data.hidden_skills)
                ? data.hidden_skills.filter(s => typeof s === 'string')
                : [],
            alternative_skills: (
                data.alternative_skills &&
                typeof data.alternative_skills === 'object' &&
                !Array.isArray(data.alternative_skills)
            )
                ? data.alternative_skills
                : {}
        };
    } catch (error) {
        console.warn('⚠️ FastAPI semantic matcher failed or offline, falling back to local JS matching.');
        return _localJSAlternativeMatch(safeResume, safeJd, safeSkills);
    }
};

/**
 * Local JS matcher fallback if Python service is offline
 */
const _localJSAlternativeMatch = (resumeText, jobDescription, skills = []) => {
    const safeResume = typeof resumeText === 'string' ? resumeText.trim() : '';
    const safeJd = typeof jobDescription === 'string' ? jobDescription.trim() : '';
    const safeSkills = Array.isArray(skills) ? skills : [];

    if (!safeResume || !safeJd) {
        return {
            semantic_match_pct: 0,
            exact_match_pct: 0,
            hidden_skills: [],
            alternative_skills: {}
        };
    }

    const jdLower = safeJd.toLowerCase();
    const rLower = safeResume.toLowerCase();

    // Map common alternative concepts
    const mappings = {
        'fastapi': 'rest apis',
        'express': 'rest apis',
        'react': 'frontend development',
        'docker': 'containerization',
        'aws': 'cloud infrastructure',
        'postgresql': 'sql'
    };

    const hiddenSkills = [];
    const alternativeSkills = {};

    safeSkills.forEach(skill => {
        if (typeof skill !== 'string') return;
        const sLower = skill.toLowerCase();
        if (mappings[sLower] && jdLower.includes(mappings[sLower])) {
            hiddenSkills.push(`Mapped candidate '${skill}' to JD requirement '${mappings[sLower]}'`);
            alternativeSkills[mappings[sLower]] = skill;
        }
    });

    // Heuristic percentage calculations
    const words = jdLower.split(/\s+/).filter(w => w.length > 4);
    let matches = 0;
    words.forEach(word => {
        if (rLower.includes(word)) matches++;
    });

    const exactMatchPct = words.length
        ? Math.round((matches / words.length) * 100)
        : 0;
    const semanticMatchPct = Math.min(
        100,
        Math.max(0, exactMatchPct + (hiddenSkills.length * 5) + (exactMatchPct > 0 || hiddenSkills.length > 0 ? 12 : 0))
    );

    return {
        semantic_match_pct: semanticMatchPct,
        exact_match_pct: exactMatchPct,
        hidden_skills: hiddenSkills,
        alternative_skills: alternativeSkills
    };
};

module.exports = {
    matchSemantically,
    _localJSAlternativeMatch
};
