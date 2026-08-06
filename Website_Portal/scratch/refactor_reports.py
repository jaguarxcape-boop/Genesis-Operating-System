import os
import re

reports_dir = r"c:\Users\user\Documents\GitHub\Genesis-Operating-System-master\PortalFrontEnd\src\pages\Admin\Finance\Reports"
files = [
    "BalanceSheet.jsx",
    "IncomeStatement.jsx",
    "CashFlowStatement.jsx",
    "TrialBalance.jsx",
    "AccountSchedules.jsx"
]

for fname in files:
    path = os.path.join(reports_dir, fname)
    with open(path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Extract the table content
    start_marker = '<div className="u-text-sm">'
    end_marker = '        )}'
    
    try:
        start_idx = content.index(start_marker)
        
        # Find the last closing brace that belongs to the data loading condition
        # A simpler way is to find the style tag and work backwards.
        style_idx = content.rindex('<style jsx="true">')
        
        # We also need to extract custom footer if any.
        has_custom_footer = 'Status: {data.is_balanced' in content
        
        # The actual renderContent is between start_marker and the closing div of u-text-sm
        # In the original, it was:
        #         ) : (
        #           <div className="u-text-sm">
        #             ...
        #           </div>
        #         )}
        
        # Let's extract everything from start_marker down to the closing div
        render_content_block = content[start_idx : style_idx]
        
        # We need to cut off the generated on footer
        footer_start = render_content_block.find('<div className="u-mt-12')
        if footer_start != -1:
            render_content_block = render_content_block[:footer_start]
            
        # Also cut off the closing `)}</div>` before footer
        # Actually, let's just find the last </div> before footer_start
        # or use regex.
        
        # Better approach: just regex out the contents inside `<div className="u-text-sm"> ... </div>`
        # Because nested divs exist, let's just use string parsing.
        
        content_parts = content.split('<div className="u-text-sm">')
        if len(content_parts) < 2:
            print(f"Skipping {fname}, no u-text-sm found")
            continue
            
        part_2 = content_parts[1]
        
        # split by '        )}'
        inner_content = part_2.split('        )}')[0].strip()
        # removing the trailing </div> from inner_content
        if inner_content.endswith('</div>'):
            inner_content = inner_content[:-6].strip()
            
        # Build the new file
        # We need to know title, subtitle, endpoint
        title_match = re.search(r"<h1 className=\"admin-title\">(.*?)</h1>", content)
        title = title_match.group(1) if title_match else fname.replace('.jsx', '')
        
        subtitle_match = re.search(r"<p className=\"admin-subtitle\">(.*?)</p>", content)
        subtitle = subtitle_match.group(1) if subtitle_match else ""
        
        endpoint_match = re.search(r"apiGet\(\`(.*?)\?", content)
        if not endpoint_match:
            endpoint_match = re.search(r"apiGet\('(.*?)'\)", content)
        endpoint = endpoint_match.group(1) if endpoint_match else ""
        
        is_as_of_only = 'start_date: \'\'' not in content
        
        new_content = f"""import React from 'react';
import {{ useTitle }} from '../../../../hooks/useTitle';
import FinancialReportWrapper from '../components/FinancialReportWrapper';

export default function {fname.replace('.jsx', '')}() {{
  useTitle('{title}');

  const renderContent = (data) => (
    <>
      {inner_content}
    </>
  );

"""
        if has_custom_footer:
            new_content += """  const renderCustomFooter = (data) => (
    <div>
      Status: {data.is_balanced ? <span className="u-text-emerald-600 u-font-bold">BALANCED</span> : <span className="u-text-red-600 u-font-bold">UNBALANCED</span>}
    </div>
  );

"""
        else:
            new_content += "  const renderCustomFooter = null;\n\n"
            
        new_content += f"""  return (
    <FinancialReportWrapper 
      title="{title}"
      subtitle="{subtitle}"
      endpoint="{endpoint}"
      isAsOfOnly={{{str(is_as_of_only).lower()}}}
      renderContent={{renderContent}}
      renderCustomFooter={{renderCustomFooter}}
    />
  );
}}
"""
        with open(path, 'w', encoding='utf-8') as f:
            f.write(new_content)
        print(f"Successfully refactored {fname}")
    except Exception as e:
        print(f"Failed {fname}: {e}")
