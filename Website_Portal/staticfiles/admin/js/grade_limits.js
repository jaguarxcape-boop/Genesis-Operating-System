document.addEventListener('DOMContentLoaded', function() {
    const limits = {
        'test_1': 15,
        'group_work': 15,
        'test_2': 15,
        'project_work': 15,
        'exam_score': 100
    };

    const container = document.getElementById('grades-group') || document.body;

    container.addEventListener('input', function(e) {
        if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'text') {
            const name = e.target.name;
            if (!name) return;

            // 1. Strip out pure letters / symbols dynamically
            e.target.value = e.target.value.replace(/[^0-9.]/g, '');

            // 2. Prevent consecutive decimals
            const dots = e.target.value.match(/\./g);
            if (dots && dots.length > 1) {
                e.target.value = e.target.value.substring(0, e.target.value.length - 1);
            }

            // 3. Enforce range limit per field
            for (const [field, maxVal] of Object.entries(limits)) {
                if (name.includes('-' + field)) {
                    let val = parseFloat(e.target.value);
                    if (!isNaN(val)) {
                        if (val > maxVal) {
                            e.target.value = maxVal; // Hard cap
                        }
                    }
                    break;
                }
            }
        }
    });

    // 4. On blur, format to empty strings or 0 nicely if it's completely blank?
    // Not strictly needed, backend uses default=0.
});
