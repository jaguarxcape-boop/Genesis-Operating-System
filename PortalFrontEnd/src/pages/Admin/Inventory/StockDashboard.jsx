import React, { useState, useEffect } from 'react';
import { useTitle } from "../../../hooks/useTitle";
import GlassCard from "../../../components/Common/GlassCard";
import GenesisLoader from "../../../components/Common/GenesisLoader";
import PremiumButton from "../../../components/Common/PremiumButton";
import { apiGet } from '../../../api/auth/client';
import { Plus, Search, Archive } from 'lucide-react';
import '../AdminCommon.css';

export default function StockDashboard() {
  useTitle('Inventory Dashboard');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchItems = async () => {
      try {
        const res = await apiGet('/finance/stock-items/');
        setItems(Array.isArray(res) ? res : (res.results || []));
      } catch (err) {
        console.error('Error fetching Inventory', err);
      } finally {
        setLoading(false);
      }
    };
    fetchItems();
  }, []);

  return (
    <div className="admin-container">
      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="admin-title">Inventory & Stock</h1>
          <p className="admin-subtitle">Manage institutional stock levels and valuations.</p>
        </div>
        <PremiumButton variant="primary">
          <Plus size={16} style={{ marginRight: '0.4rem' }} /> Add Stock Item
        </PremiumButton>
      </div>

      <GlassCard>
        <div style={{ padding: '1rem', display: 'flex', gap: '1rem' }}>
           <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
              <Search size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
              <input type="text" className="premium-input" placeholder="Search Item Name or SKU..." style={{ paddingLeft: '2.5rem', width: '100%' }} />
           </div>
        </div>
        
        {loading ? (
          <div style={{ padding: '3rem' }}><GenesisLoader message="Loading Stock..." /></div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="premium-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Item Name</th>
                  <th>Category</th>
                  <th>Current Stock</th>
                  <th>Reorder Level</th>
                  <th>Unit Value</th>
                  <th>Total Valuation</th>
                </tr>
              </thead>
              <tbody>
                {items.length > 0 ? (
                  items.map(item => {
                    const currentStock = parseFloat(item.current_stock || 0);
                    const unitValue = parseFloat(item.unit_value || 0);
                    const reorderLevel = parseFloat(item.reorder_level || 0);
                    return (
                      <tr key={item.id}>
                        <td><strong style={{ color: '#00d2ff' }}>{item.sku || 'N/A'}</strong></td>
                        <td>{item.name}</td>
                        <td>{item.category_name || 'General'}</td>
                        <td>
                          <span style={{ color: currentStock <= reorderLevel ? '#ef4444' : '#34d399', fontWeight: 'bold' }}>
                            {currentStock} {item.unit_of_measure}
                          </span>
                        </td>
                        <td>{reorderLevel}</td>
                        <td>GHS {unitValue.toFixed(2)}</td>
                        <td>GHS {(currentStock * unitValue).toFixed(2)}</td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'rgba(255,255,255,0.5)' }}>
                      No Inventory Items found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
