import React, { useState, useEffect } from 'react';
import { Settings, Plus, Edit } from 'lucide-react';
import { useAuthStore } from '../../../../store/authStore';

const SalaryStructures = () => {
    const { accessToken: token } = useAuthStore();
    const [structures, setStructures] = useState([]);

    useEffect(() => {
        const fetchStructures = async () => {
            try {
                const response = await fetch('/api/finance/salary-structures/', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (response.ok) {
                    const data = await response.json();
                    setStructures(data.results || []);
                }
            } catch (error) {
                console.error("Failed to fetch salary structures", error);
            }
        };
        fetchStructures();
    }, [token]);

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-slate-100 flex items-center">
                    <Settings className="mr-3" /> Salary Structures
                </h1>
                <button className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded flex items-center transition-colors">
                    <Plus size={16} className="mr-2" /> New Structure
                </button>
            </div>

            <div className="bg-slate-800 border border-slate-700 rounded-xl">
                <div className="p-6 border-b border-slate-700">
                    <h3 className="text-lg font-semibold text-slate-100">Configured Structures</h3>
                </div>
                <div className="p-6">
                    {structures.length === 0 ? (
                        <div className="text-slate-400 p-8 text-center border-2 border-dashed border-slate-700 rounded-lg">
                            No salary structures configured yet.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {structures.map(structure => (
                                <div key={structure.id} className="p-4 bg-slate-900 rounded-lg border border-slate-700 flex justify-between items-center hover:border-slate-500 transition-colors">
                                    <div>
                                        <h3 className="font-semibold text-slate-100">{structure.name}</h3>
                                        <p className="text-sm text-slate-400">{structure.components?.length || 0} Components attached</p>
                                    </div>
                                    <button className="text-blue-400 hover:text-blue-300">
                                        <Edit size={18} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default SalaryStructures;
