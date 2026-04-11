/**
 * Smart Form Filter (Vanilla JS) - Reliable DOM Manipulation
 * Physically removes/restores options instead of hiding them.
 */
document.addEventListener('DOMContentLoaded', function() {
    'use strict';

    const departmentSelect = document.getElementById('id_department');
    if (!departmentSelect) return;

    const formsFrom = document.getElementById('id_forms_from');
    if (!formsFrom) return;

    // Store ALL original options once on load
    const allOptions = Array.from(formsFrom.options).map(opt => ({
        value: opt.value,
        text: opt.text,
        element: opt.cloneNode(true)
    }));

    function filterForms() {
        const selectedValue = departmentSelect.value;
        const searchTag = `[${selectedValue}]`;

        // Clear the select box completely
        formsFrom.innerHTML = '';

        allOptions.forEach(optData => {
            // If no department selected, show all
            if (!selectedValue || selectedValue === '') {
                formsFrom.appendChild(optData.element.cloneNode(true));
            } else if (optData.text.includes(searchTag)) {
                formsFrom.appendChild(optData.element.cloneNode(true));
            }
        });
    }

    departmentSelect.addEventListener('change', filterForms);

    // Run once after the horizontal filter widget finishes loading
    setTimeout(function() {
        // Re-collect all options AFTER the widget has rendered
        const freshOptions = Array.from(formsFrom.options).map(opt => ({
            value: opt.value,
            text: opt.text,
            element: opt.cloneNode(true)
        }));
        allOptions.length = 0;
        freshOptions.forEach(o => allOptions.push(o));

        filterForms();
    }, 600);
});
